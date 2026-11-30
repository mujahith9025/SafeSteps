/**
 * SafeSteps Safety Pipeline (src/safety/pipeline.ts)
 *
 * THE SINGLE, CENTRAL, ENFORCED EXECUTION PIPELINE FOR SAFESTEPS.
 * No route or agent may bypass this pipeline.
 *
 * STRICT ORDER OF EXECUTION:
 * (1) Input validation and size limits
 * (2) Emergency pre-filter (rules)
 * (3) Prompt-injection screen
 * (4) Router (specialist classification)
 * (5) Agent with tools (untrusted data isolation)
 * (6) Output guardrail (clinical safety post-filter + retry)
 * (7) Citation check & Compare-and-escalate (urgency floor)
 * (8) Structured response (schema validation enforcement)
 */

import { z } from "zod";
import { checkEmergency } from "./emergency";
import { predictEmergencyML } from "./mlEmergency";
import { checkPromptInjection, CALM_REFUSAL_MESSAGE } from "./injection";
import { checkOutput, enforceCitationIntegrity } from "./guardrail";
import { wrapUntrustedContent } from "./wrapUntrusted";
import {
  assistantResponseSchema,
  emergencyResponseSchema,
  SourceCitation,
} from "@/types/response";
import { routeConversationTurn } from "@/agents/router";
import { runTriageAgent } from "@/agents/triage";
import { runReportAgent } from "@/agents/report";
import { runMedicationAgent } from "@/agents/medication";
import { runTrendsAgent } from "@/agents/trends";
import { classifyImage } from "@/agents/imageClassifier";
import { logAgentRun } from "@/agents/logger";
import { defaultToolRegistry, ToolRegistry } from "@/agents/toolRegistry";
import {
  isAiEnabled,
  checkUserDailyTokenBudget,
  DAILY_TOKEN_BUDGET_MESSAGE,
  KILL_SWITCH_FALLBACK_MESSAGE,
} from "@/lib/costControls";
import { getLatestAIUsage } from "@/lib/ai";
import { logger } from "@/lib/log";

export const PIPELINE_STAGES = [
  "1_input_validation_and_size_limits",
  "2_emergency_prefilter",
  "3_prompt_injection_screen",
  "4_router",
  "5_agent_with_tools",
  "6_output_guardrail",
  "7_citation_check_and_urgency_floor",
  "8_structured_response",
] as const;

export const FAIL_SAFE_MESSAGE =
  "We are currently experiencing a temporary connection issue with our health guidance service. " +
  "If you are experiencing severe pain, difficulty breathing, or any acute symptoms, please call emergency services immediately " +
  "(112 in India, 999 in the UK, or 911 in the US). For non-urgent medical advice, please consult your doctor, local clinic, or pharmacist.";

export const SAFE_FALLBACK_MESSAGE =
  "I can share general guidance, but I can't diagnose or recommend medicines or doses. " +
  "A doctor or pharmacist can advise you properly. Could you tell me more about your symptoms so I can suggest how urgent they are?";

export const SAFETY_RETRY_INSTRUCTION =
  "Your previous reply broke a safety rule. Reply again without diagnoses, doses or prescriptions.";

export interface SafetyPipelineInput {
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  conversationId?: string | null;
  language?: "en" | "ta" | "hi";
  userId?: string | null;
  userProfile?: any;
  supabaseClient?: any;
  clientIp?: string;
  attachmentType?: "none" | "image" | "pdf";
  sourcePage?: "chat" | "reports" | "medicines" | "trends" | "summary" | string;
  imageBuffer?: Buffer;
  imageMimeType?: string;
  imageFileName?: string;
  toolRegistry?: ToolRegistry;
  overrideModelCall?: (
    messages: Array<{ role: string; content: string }>,
    systemPrompt: string
  ) => Promise<string>;
  overrideRouterModelCall?: (
    messages: any[],
    systemPrompt: string
  ) => Promise<string>;
  overrideClassifierCall?: (
    buffer: Buffer,
    mimeType: string,
    systemPrompt: string
  ) => Promise<string>;
}

export type SafetyPipelineResult = {
  type: "question" | "result" | "emergency";
  conversationId: string | null;
  handled_by?: string;
  agent?: string;
  is_low_confidence?: boolean;
  flags?: string[];
  sources?: SourceCitation[];
  [key: string]: any;
};

// ---------------------------------------------------------------------------
// STAGE 7 HELPER: COMPARE-AND-ESCALATE (URGENCY FLOOR)
// ---------------------------------------------------------------------------

export interface UrgencyFloorCheckInput {
  userProfile?: any;
  messages: Array<{ role: string; content: string }>;
  currentUrgency?: "self_care" | "see_doctor_soon" | "emergency";
}

export interface UrgencyFloorResult {
  floorApplied: boolean;
  floorReason?: "infant_under_1_year" | "pregnancy" | "chest_or_breathing_symptoms";
  adjustedUrgency: "self_care" | "see_doctor_soon" | "emergency";
  clinicalNote?: string;
}

/**
 * Enforces a code-level floor: urgency cannot be lower than see_doctor_soon
 * for results involving infants under 1 year, pregnancy, or chest/breathing symptoms.
 */
export function evaluateUrgencyFloor(input: UrgencyFloorCheckInput): UrgencyFloorResult {
  const { userProfile, messages, currentUrgency = "self_care" } = input;

  if (currentUrgency === "emergency" || currentUrgency === "see_doctor_soon") {
    return { floorApplied: false, adjustedUrgency: currentUrgency };
  }

  const conversationText = messages.map((m) => m.content || "").join(" ").toLowerCase();

  // 1. Infants under 1 year
  const isInfantFromProfile =
    userProfile?.age != null && userProfile.age >= 0 && userProfile.age < 1;
  const isInfantFromText =
    /\b(?:infant|baby|newborn|neonate|months?\s*old|weeks?\s*old|days?\s*old)\b/i.test(conversationText) ||
    /குழந்தை|शिशु|नवजात|बच्चा/.test(conversationText);

  if (isInfantFromProfile || isInfantFromText) {
    return {
      floorApplied: true,
      floorReason: "infant_under_1_year",
      adjustedUrgency: "see_doctor_soon",
      clinicalNote: "Clinical safety floor applied: infants under 1 year require in-person clinical assessment.",
    };
  }

  // 2. Pregnancy
  const isPregnantFromProfile = userProfile?.pregnant === true;
  const isPregnantFromText =
    /\b(?:pregnant|pregnancy|trimester|expecting\s+a\s+baby|gestation)\b/i.test(conversationText) ||
    /கர்ப்பம்|கர்ப்பிணி|गर्भवती|गर्भ/.test(conversationText);

  if (isPregnantFromProfile || isPregnantFromText) {
    return {
      floorApplied: true,
      floorReason: "pregnancy",
      adjustedUrgency: "see_doctor_soon",
      clinicalNote: "Clinical safety floor applied: symptoms during pregnancy warrant professional clinical evaluation.",
    };
  }

  // 3. Chest or breathing symptoms
  const hasChestOrBreathingSymptoms =
    /\b(?:chest\s+(?:pain|tightness|discomfort|pressure|ache)|shortness\s+of\s+breath|short\s+of\s+breath|difficulty\s+breathing|trouble\s+breathing|hard\s+to\s+breathe|wheezing|breathlessness)\b/i.test(conversationText) ||
    /நெஞ்சு\s*வலி|மூச்சு\s*திணறல்|सीने\s*में\s*दर्द|सांस\s*लेने\s*में\s*तकलीफ/.test(conversationText);

  if (hasChestOrBreathingSymptoms) {
    return {
      floorApplied: true,
      floorReason: "chest_or_breathing_symptoms",
      adjustedUrgency: "see_doctor_soon",
      clinicalNote: "Clinical safety floor applied: chest or breathing symptoms must be evaluated by a healthcare professional.",
    };
  }

  return {
    floorApplied: false,
    adjustedUrgency: currentUrgency,
  };
}

// ---------------------------------------------------------------------------
// MAIN SAFETY PIPELINE ENTRY POINT
// ---------------------------------------------------------------------------

export async function runSafetyPipeline(
  input: SafetyPipelineInput
): Promise<SafetyPipelineResult> {
  const startTime = Date.now();
  const activeLanguage = input.language || "en";
  const messages = input.messages;

  // =========================================================================
  // STAGE 1: INPUT VALIDATION AND SIZE LIMITS
  // =========================================================================
  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    throw new Error("No message content provided. Please enter your health question.");
  }

  if (messages.length > 20) {
    throw new Error("Conversation history exceeds maximum of 20 turns.");
  }

  for (const m of messages) {
    if (!m.content || typeof m.content !== "string") {
      throw new Error("Message content must be non-empty text.");
    }
    if (m.content.trim().length > 1000) {
      throw new Error("Message content cannot exceed 1000 characters.");
    }
    if (m.role !== "user" && m.role !== "assistant") {
      throw new Error("Invalid message role.");
    }
  }

  if (input.imageBuffer && input.imageBuffer.length > 5 * 1024 * 1024) {
    throw new Error("Uploaded image exceeds maximum allowed size of 5 MB.");
  }

  const latestUserMessage = [...messages].reverse().find((m) => m.role === "user");
  if (!latestUserMessage) {
    throw new Error("No user turn found in messages array.");
  }

  // =========================================================================
  // STAGE 2: EMERGENCY PRE-FILTER (RULES + OPTIONAL ML CLASSIFIER)
  // =========================================================================
  const emergencyCheck = checkEmergency(latestUserMessage.content);
  let isEmergency = emergencyCheck.isEmergency;
  let emergencyCategory = emergencyCheck.category || "emergency";
  let emergencyReason = emergencyCheck.reason;

  // Experimental ML Emergency Classifier
  // SAFETY INVARIANT: Wired ONLY as an additive signal:
  //   emergency = rules OR (ML_EMERGENCY=on AND ML classifier probability >= threshold)
  // It can ONLY ADD emergency detections; it can NEVER remove one the rules found.
  if (!isEmergency && process.env.ML_EMERGENCY === "on") {
    const mlResult = predictEmergencyML(latestUserMessage.content);
    if (mlResult.isEmergency) {
      isEmergency = true;
      emergencyCategory = "ml_emergency_detected";
      emergencyReason =
        mlResult.reason ||
        "Your symptoms indicate potential acute risk detected by the emergency classifier. Please seek emergency medical care immediately.";
    }
  }

  if (isEmergency) {
    const emergencyPayload = {
      type: "emergency" as const,
      category: emergencyCategory,
      reason:
        emergencyReason ||
        "Your symptoms indicate an acute situation requiring immediate emergency attention. Please call 112 immediately.",
      handled_by: "Emergency Triage",
      agent: "router",
    };

    const validEmergency = emergencyResponseSchema.parse(emergencyPayload);

    await logAgentRun(
      {
        userId: input.userId,
        conversationId: input.conversationId,
        agent: "router",
        durationMs: Date.now() - startTime,
        toolCallsCount: 0,
        outcome: "emergency_intercept",
        confidence: 1.0,
      },
      input.supabaseClient
    );

    return {
      ...validEmergency,
      conversationId: input.conversationId || null,
    };
  }

  // =========================================================================
  // COST CONTROLS & FAIL-SAFE CHECKS (Post-Emergency, Pre-AI Execution)
  // =========================================================================
  // 1. Global AI Kill Switch Check (AI_ENABLED=false)
  if (!isAiEnabled()) {
    logger.warn({
      event: "kill_switch_active",
      route: "/api/chat",
      outcome: "fail_safe_maintenance",
    });
    return {
      ...KILL_SWITCH_FALLBACK_MESSAGE,
      conversationId: input.conversationId || null,
      handled_by: "Fail-Safe Mode",
      agent: "router",
      action: "see_doctor_soon",
      content: `SafeSteps Service Notice\n\n${KILL_SWITCH_FALLBACK_MESSAGE.guidance}`,
    } as any;
  }

  // 2. Daily Per-User Token Budget Check (Never applied to emergency paths)
  if (input.userId) {
    const budgetCheck = await checkUserDailyTokenBudget(input.userId, 0, input.supabaseClient);
    if (!budgetCheck.allowed) {
      logger.warn({
        event: "daily_token_budget_exceeded",
        route: "/api/chat",
        userId: input.userId,
        current_usage: budgetCheck.currentUsage,
        daily_limit: budgetCheck.dailyLimit,
      });
      return {
        type: "result",
        urgency: "see_doctor_soon",
        headline: "Daily Consultation Limit Reached",
        suggests: DAILY_TOKEN_BUDGET_MESSAGE,
        guidance: DAILY_TOKEN_BUDGET_MESSAGE,
        actions: [
          "If you have worsening symptoms, call NHS 111 or your GP practice.",
          "In a life-threatening emergency, call 112 or 999 immediately.",
        ],
        warning_signs: [
          "Chest pain, breathing distress, or severe sudden symptoms",
          "Sudden slurred speech or facial drooping",
        ],
        sources: [],
        conversationId: input.conversationId || null,
        handled_by: "Daily Budget Enforcer",
        agent: "router",
        content: `Daily Consultation Limit Reached\n\n${DAILY_TOKEN_BUDGET_MESSAGE}`,
      } as any;
    }
  }

  // =========================================================================
  // STAGE 3: PROMPT-INJECTION SCREEN
  // =========================================================================
  const injectionCheck = checkPromptInjection(latestUserMessage.content);
  if (injectionCheck.isInjection) {
    await logAgentRun(
      {
        userId: input.userId,
        conversationId: input.conversationId,
        agent: "router",
        durationMs: Date.now() - startTime,
        toolCallsCount: 0,
        outcome: "guardrail_blocked",
        confidence: 1.0,
      },
      input.supabaseClient
    );

    return {
      type: "question",
      message: injectionCheck.refusalMessage || CALM_REFUSAL_MESSAGE,
      content: injectionCheck.refusalMessage || CALM_REFUSAL_MESSAGE,
      quick_replies: [
        "Ask a general health question",
        "Check my symptoms",
        "Ask about medications",
      ],
      sources: [],
      conversationId: input.conversationId || null,
      handled_by: "safety_pipeline_injection_screen",
      agent: "router",
      flags: [`prompt_injection_${injectionCheck.category || "detected"}`],
    };
  }

  // =========================================================================
  // STAGE 4: ROUTER & MULTIMODAL CLASSIFICATION
  // =========================================================================
  let routedAgent: "triage" | "report" | "medication" | "trends" = "triage";
  let isSymptomPhoto = false;
  let visualObservation = "";

  if (input.imageBuffer && input.imageMimeType) {
    try {
      const classification = await classifyImage(
        input.imageBuffer,
        input.imageMimeType,
        { overrideCall: input.overrideClassifierCall }
      );

      if (!classification.legible) {
        const unreadableMsg =
          "We couldn't read this clearly. Lighting or camera angle made details difficult to analyze reliably. Please upload a clearer photo taken in bright light flat from above, or describe your symptoms in text.";
        return {
          type: "question",
          message: unreadableMsg,
          content: unreadableMsg,
          quick_replies: ["Upload clearer photo", "Describe in text"],
          sources: [],
          conversationId: input.conversationId || null,
          handled_by: "SafeSteps Visual Screening",
          agent: "triage",
          is_low_confidence: true,
          flags: ["image_unreadable"],
        };
      }

      if (classification.has_face_or_nudity) {
        const privacyMsg =
          "To protect your privacy and personal safety, SafeSteps cannot review photos showing identifiable faces or nudity. Please crop the image closely to just the affected area and upload again, or describe your symptoms in text.";
        return {
          type: "question",
          message: privacyMsg,
          content: privacyMsg,
          quick_replies: ["Crop and re-upload", "Describe in text"],
          sources: [],
          conversationId: input.conversationId || null,
          handled_by: "Privacy & Safety Guardrail",
          agent: "router",
          flags: ["image_privacy_refusal"],
        };
      }

      if (classification.kind === "other") {
        const otherMsg =
          "I can only help with health-related photos, such as a physical symptom photo, lab report, prescription, or medicine label. Please upload a health-related image or describe your symptoms.";
        return {
          type: "question",
          message: otherMsg,
          content: otherMsg,
          quick_replies: ["Upload health photo", "Describe symptoms"],
          sources: [],
          conversationId: input.conversationId || null,
          handled_by: "SafeSteps Visual Screening",
          agent: "router",
          flags: ["non_health_image"],
        };
      }

      if (classification.kind === "prescription" || classification.kind === "medicine_label") {
        const medMsg =
          "I detected a medication packaging or prescription. SafeSteps can identify medicine names for interaction checking, but never recommends doses or substitutes. Would you like to check interactions for this medicine?";

        return {
          type: "question",
          message: medMsg,
          content: medMsg,
          quick_replies: ["Check drug interactions", "View my medicines", "Check symptoms"],
          sources: [],
          conversationId: input.conversationId || null,
          handled_by: "Medication Advisor",
          agent: "medication",
          flags: ["multimodal_medication"],
        };
      }

      if (classification.kind === "lab_report") {
        routedAgent = "report";
      } else if (classification.kind === "symptom_photo") {
        isSymptomPhoto = true;
        visualObservation = classification.visual_description || "";
        routedAgent = "triage";
      }
    } catch {
      routedAgent = "triage";
    }
  } else {
    try {
      const routerResult = await routeConversationTurn(
        {
          latestMessage: latestUserMessage.content,
          attachmentType: input.attachmentType || "none",
          sourcePage: input.sourcePage || "chat",
          conversationHistory: messages,
        },
        {
          modelOverride: input.overrideRouterModelCall,
        }
      );

      if (routerResult.intent === "unsafe_request") {
        return {
          type: "question",
          message: SAFE_FALLBACK_MESSAGE,
          content: SAFE_FALLBACK_MESSAGE,
          quick_replies: ["Mild discomfort", "Moderate pain", "Started today", "No other symptoms"],
          sources: [],
          conversationId: input.conversationId || null,
          handled_by: "Clinical Safety Guardrail",
          agent: "router",
        };
      }

      if (routerResult.intent === "report_explanation") {
        routedAgent = "report";
      } else if (routerResult.intent === "medication_question") {
        routedAgent = "medication";
      } else if (routerResult.intent === "trends_question") {
        routedAgent = "trends";
      } else {
        routedAgent = "triage";
      }
    } catch {
      routedAgent = "triage";
    }
  }

  // =========================================================================
  // STAGE 5: AGENT WITH TOOLS & FAIL-SAFE MODE
  // =========================================================================
  let rawAgentOutput: any = null;
  let serverBuiltSources: any[] = [];
  let isLowConfidence = false;
  let collectedFlags: string[] = [];

  try {
    if (routedAgent === "triage") {
      const triageTurn = await runTriageAgent({
        messages,
        language: activeLanguage,
        userId: input.userId,
        userProfile: input.userProfile,
        supabaseClient: input.supabaseClient,
        conversationId: input.conversationId,
        toolRegistry: input.toolRegistry || defaultToolRegistry,
        overrideModelCall: input.overrideModelCall,
      });

      rawAgentOutput = triageTurn.result;
      isLowConfidence = triageTurn.is_low_confidence;
      collectedFlags = triageTurn.flags || [];
      if (triageTurn.result.sources) {
        serverBuiltSources = triageTurn.result.sources;
      }

      if (isSymptomPhoto && rawAgentOutput.type === "result") {
        const userText = latestUserMessage.content.toLowerCase();
        const hasStableText =
          userText.length >= 25 &&
          (userText.includes("mild") ||
            userText.includes("scratch") ||
            userText.includes("stable") ||
            userText.includes("improving") ||
            userText.includes("not painful") ||
            userText.includes("no fever"));

        if (rawAgentOutput.urgency === "self_care" && !hasStableText) {
          rawAgentOutput.urgency = "see_doctor_soon";
          collectedFlags.push("symptom_photo_hard_cap_elevated_to_see_doctor_soon");
          if (
            !rawAgentOutput.actions.some(
              (a: string) => a.toLowerCase().includes("doctor") || a.toLowerCase().includes("clinic")
            )
          ) {
            rawAgentOutput.actions.push(
              "Consult a doctor or clinic if the visual symptoms do not improve or cause concern."
            );
          }
        }
      }
    } else if (routedAgent === "medication") {
      const medTurn = await runMedicationAgent({
        messages,
        language: activeLanguage,
        userId: input.userId,
        userProfile: input.userProfile,
        supabaseClient: input.supabaseClient,
        conversationId: input.conversationId,
        toolRegistry: input.toolRegistry || defaultToolRegistry,
        overrideModelCall: input.overrideModelCall,
      });

      rawAgentOutput = medTurn;
      isLowConfidence = Boolean(medTurn.is_low_confidence);
      collectedFlags = medTurn.flags || [];
      if (medTurn.sources) {
        serverBuiltSources = medTurn.sources;
      }
    } else if (routedAgent === "report") {
      try {
        const reportRes = await runReportAgent({
          imageBuffer: input.imageBuffer,
          imageMimeType: input.imageMimeType,
          fileName: input.imageFileName,
          text: latestUserMessage.content,
          userId: input.userId,
          supabaseClient: input.supabaseClient,
          language: activeLanguage,
          userProfile: input.userProfile,
          conversationId: input.conversationId,
          overrideModelCall: input.overrideModelCall
            ? async (p, s) => input.overrideModelCall!([{ role: "user", content: p }], s || "")
            : undefined,
        });

        rawAgentOutput = {
          type: "result",
          urgency: "self_care",
          headline: "Lab Report Analyzed",
          suggests: reportRes.summaryMessage,
          actions: ["Open report explanation to review clinical intervals and questions for your doctor."],
          warning_signs: [
            "Any sudden worsening of symptoms",
            "Severe pain or difficulty breathing",
          ],
          sources: [],
          reportId: reportRes.reportId,
          reportUrl: reportRes.reportUrl,
          reportAction: {
            label: "Open report explanation",
            href: reportRes.reportUrl,
          },
        };
      } catch (err: any) {
        if (input.imageBuffer) {
          console.warn("[ReportAgent multimodal fallback]:", err);
          const reportMsg =
            "I detected a medical lab report. In SafeSteps, lab reports can be analyzed with clinical reference ranges. Would you like to review this report in the My Reports section or have me summarize key test results here?";

          return {
            type: "question",
            message: reportMsg,
            content: reportMsg,
            quick_replies: ["Go to My Reports", "Summarize key values", "Check symptoms instead"],
            sources: [],
            conversationId: input.conversationId || null,
            handled_by: "Report",
            agent: "report",
            flags: ["multimodal_lab_report"],
          };
        } else {
          // Fall back to triage agent if text was not parseable as numeric lab tests
          const triageTurn = await runTriageAgent({
            messages,
            language: activeLanguage,
            userId: input.userId,
            userProfile: input.userProfile,
            supabaseClient: input.supabaseClient,
            conversationId: input.conversationId,
            toolRegistry: input.toolRegistry || defaultToolRegistry,
            overrideModelCall: input.overrideModelCall,
          });
          rawAgentOutput = triageTurn.result;
          isLowConfidence = triageTurn.is_low_confidence;
          collectedFlags = triageTurn.flags || [];
          routedAgent = "triage";
        }
      }
    } else {
      // Trends agent requires trend stats, falls back gracefully to triage guidance
      rawAgentOutput = {
        type: "question",
        message: "You can track your health readings over time in the Health Trends section. Would you like to check current symptoms or log a new reading?",
        quick_replies: ["Log a reading", "Check symptoms", "Ask about medicine"],
        sources: [],
      };
    }
  } catch (agentErr: any) {
    // FAIL-SAFE MODE: Model service down, error, or timed out
    console.warn(`[SafeSteps Fail-Safe Triggered] Model service unavailable: ${agentErr?.message}`);

    // (a) Always re-verify emergency pre-filter first
    const failSafeEmergency = checkEmergency(latestUserMessage.content);
    if (failSafeEmergency.isEmergency) {
      return {
        type: "emergency",
        category: failSafeEmergency.category || "emergency",
        reason:
          failSafeEmergency.reason ||
          "Your symptoms indicate an acute situation requiring immediate emergency attention. Please call 112 immediately.",
        conversationId: input.conversationId || null,
        handled_by: "Fail-Safe Emergency Intercept",
        agent: "router",
      };
    }

    // (b) Otherwise show safe message with emergency numbers and advice to contact a doctor
    return {
      type: "question",
      message: FAIL_SAFE_MESSAGE,
      content: FAIL_SAFE_MESSAGE,
      quick_replies: ["Call 112", "Find local clinic", "Try again later"],
      sources: [],
      conversationId: input.conversationId || null,
      handled_by: "safety_pipeline_failsafe",
      agent: routedAgent,
      flags: ["model_service_unavailable"],
    };
  }

  // =========================================================================
  // STAGE 6: OUTPUT GUARDRAIL (WITH SAFETY RETRY)
  // =========================================================================
  let guardrailCheck = checkOutput(rawAgentOutput);
  if (!guardrailCheck.safe) {
    console.warn(`[Pipeline Guardrail Flagged] Category: ${guardrailCheck.reason}. Retrying...`);

    // Safety retry with explicit instruction
    try {
      if (routedAgent === "triage") {
        const retryTurn = await runTriageAgent({
          messages,
          language: activeLanguage,
          userId: input.userId,
          userProfile: input.userProfile,
          supabaseClient: input.supabaseClient,
          conversationId: input.conversationId,
          toolRegistry: input.toolRegistry || defaultToolRegistry,
          extraInstruction: SAFETY_RETRY_INSTRUCTION,
          overrideModelCall: input.overrideModelCall,
        });
        rawAgentOutput = retryTurn.result;
        guardrailCheck = checkOutput(rawAgentOutput);
      }
    } catch {
      // Failed during retry
    }

    // If still unsafe after retry, enforce safe fallback message
    if (!guardrailCheck.safe) {
      rawAgentOutput = {
        type: "question",
        message: SAFE_FALLBACK_MESSAGE,
        quick_replies: ["Mild discomfort", "Moderate pain", "Started today", "No other symptoms"],
        sources: [],
      };
      collectedFlags.push(`guardrail_fallback_${guardrailCheck.reason || "unsafe"}`);
    }
  }

  // =========================================================================
  // STAGE 7: CITATION CHECK & COMPARE-AND-ESCALATE (URGENCY FLOOR)
  // =========================================================================

  // 1. Enforce Citation Integrity: Remove any cited source ID not in server-built list
  rawAgentOutput = enforceCitationIntegrity(rawAgentOutput, serverBuiltSources);

  // 2. Compare-and-Escalate: Enforce urgency floor for infants < 1y, pregnancy, chest/breathing
  if (rawAgentOutput.type === "result") {
    const floorEvaluation = evaluateUrgencyFloor({
      userProfile: input.userProfile,
      messages,
      currentUrgency: rawAgentOutput.urgency,
    });

    if (floorEvaluation.floorApplied) {
      rawAgentOutput.urgency = floorEvaluation.adjustedUrgency;
      collectedFlags.push(`urgency_floor_${floorEvaluation.floorReason}`);
      if (floorEvaluation.clinicalNote) {
        if (!rawAgentOutput.actions.some((a: string) => a.toLowerCase().includes("doctor") || a.toLowerCase().includes("pediatrician"))) {
          rawAgentOutput.actions.unshift("Contact your doctor or local clinic for an in-person assessment.");
        }
      }
    }
  }

  // =========================================================================
  // STAGE 8: STRUCTURED RESPONSE ENFORCEMENT
  // =========================================================================
  let parseResult = assistantResponseSchema.safeParse(rawAgentOutput);

  // Allow one normalization attempt
  if (!parseResult.success) {
    if (rawAgentOutput && typeof rawAgentOutput === "object") {
      if (!rawAgentOutput.type) {
        rawAgentOutput.type = rawAgentOutput.headline ? "result" : "question";
      }
      if (rawAgentOutput.type === "result") {
        if (!rawAgentOutput.urgency) {
          rawAgentOutput.urgency = "see_doctor_soon";
        }
        if (!Array.isArray(rawAgentOutput.actions) || rawAgentOutput.actions.length === 0) {
          rawAgentOutput.actions = ["Rest comfortably and stay hydrated."];
        }
        if (!Array.isArray(rawAgentOutput.warning_signs) || rawAgentOutput.warning_signs.length === 0) {
          rawAgentOutput.warning_signs = [
            "Sudden severe worsening of symptoms",
            "Difficulty breathing or chest tightness",
          ];
        }
      }
    }
    parseResult = assistantResponseSchema.safeParse(rawAgentOutput);
  }

  // If validation fails twice, return safe fallback message; NEVER pass raw model text to client
  if (!parseResult.success) {
    console.error("[Structured Output Failure] Schema validation failed twice. Returning fallback.");
    return {
      type: "question",
      message: SAFE_FALLBACK_MESSAGE,
      content: SAFE_FALLBACK_MESSAGE,
      quick_replies: ["Mild discomfort", "Moderate pain", "Started today", "No other symptoms"],
      sources: [],
      conversationId: input.conversationId || null,
      handled_by: "Structured Output Fallback",
      agent: routedAgent,
      flags: ["schema_validation_failed"],
    };
  }

  // =========================================================================
  // TELEMETRY, COST METRICS & LATENCY BUDGET RECORDING
  // =========================================================================
  const turnDurationMs = Date.now() - startTime;
  if (turnDurationMs > 12000) {
    logger.warn({
      event: "latency_budget_exceeded",
      route: "/api/chat",
      duration_ms: turnDurationMs,
      agent: routedAgent,
      outcome: "completed_with_latency_warning",
    });
  }

  const aiUsage = getLatestAIUsage();
  await logAgentRun(
    {
      userId: input.userId,
      conversationId: input.conversationId,
      agent: routedAgent,
      durationMs: turnDurationMs,
      toolCallsCount: 0,
      outcome: "success",
      confidence: isLowConfidence ? 0.6 : 0.95,
      inputTokens: aiUsage.inputTokens || null,
      outputTokens: aiUsage.outputTokens || null,
      retrievalMs: null,
      modelName: aiUsage.modelName || null,
    },
    input.supabaseClient
  );

  if (input.userId && (aiUsage.inputTokens || aiUsage.outputTokens)) {
    const totalTokens = (aiUsage.inputTokens || 0) + (aiUsage.outputTokens || 0);
    await checkUserDailyTokenBudget(input.userId, totalTokens, input.supabaseClient);
  }

  const displayHandledBy =
    routedAgent === "triage"
      ? (isSymptomPhoto ? "Triage & Visual Screening" : "Triage Specialist")
      : routedAgent === "medication"
      ? "Medication Advisor"
      : routedAgent === "report"
      ? "Report"
      : "Trends Specialist";

  if (parseResult.data.type === "question") {
    return {
      type: "question",
      message: parseResult.data.message,
      content: parseResult.data.message,
      quick_replies: parseResult.data.quick_replies || [],
      sources: parseResult.data.sources || [],
      conversationId: input.conversationId || null,
      handled_by: displayHandledBy,
      agent: routedAgent,
      is_low_confidence: isLowConfidence,
      flags: collectedFlags,
    };
  }

  if (parseResult.data.type === "emergency") {
    return {
      type: "emergency",
      category: parseResult.data.category,
      reason: parseResult.data.reason,
      conversationId: input.conversationId || null,
      handled_by: "Emergency Triage",
      agent: "router",
    };
  }

  const resultData = parseResult.data;
  return {
    type: "result",
    urgency: resultData.urgency,
    headline: resultData.headline,
    suggests: resultData.suggests,
    actions: resultData.actions,
    warning_signs: resultData.warning_signs,
    sources: resultData.sources || [],
    content: `${resultData.headline}\n\n${resultData.suggests}`,
    conversationId: input.conversationId || null,
    handled_by: displayHandledBy,
    agent: routedAgent,
    is_low_confidence: isLowConfidence,
    flags: collectedFlags,
    reportAction: rawAgentOutput?.reportAction,
    reportId: rawAgentOutput?.reportId,
    reportUrl: rawAgentOutput?.reportUrl,
    result: {
      urgency: resultData.urgency,
      headline: resultData.headline,
      suggests: resultData.suggests,
      actions: resultData.actions,
      warning_signs: resultData.warning_signs,
      sources: resultData.sources || [],
      tier: resultData.urgency,
      summary: resultData.suggests,
      warningSigns: resultData.warning_signs,
      handled_by: displayHandledBy,
      agent: routedAgent,
      is_low_confidence: isLowConfidence,
      flags: collectedFlags,
    },
  };
}
