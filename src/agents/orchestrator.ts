import { checkEmergency } from '@/safety/emergency'
import { checkOutput } from '@/safety/guardrail'
import { runSafetyPipeline } from '@/safety/pipeline'
import { generateAIResponse } from '@/lib/ai'
import {
  questionResponseSchema,
  resultResponseSchema,
  emergencyResponseSchema,
  QuestionResponse,
  ResultResponse,
} from '@/types/response'
import { logAgentRun, AgentRunOutcome } from './logger'
import { routeConversationTurn } from './router'
import { runTriageAgent, TriageTurnOutput } from './triage'
import { classifyImage } from './imageClassifier'
import { runReportAgent } from './report'
import { runMedicationAgent } from './medication'
import { runTrendsAgent } from './trends'
import { computeTrendStatistics } from '@/trends/stats'
import { determineReadingStatus } from '@/trends/ranges'
import { HealthReading, MetricType } from '@/trends/types'
import { AgentName } from './types'

export const SAFETY_RETRY_INSTRUCTION =
  'Your previous reply broke a safety rule. Reply again without diagnoses, doses or prescriptions.'

export const SAFE_FALLBACK_MESSAGE =
  "I can share general guidance, but I can't diagnose or recommend medicines or doses. A doctor or pharmacist can advise you properly. Could you tell me more about your symptoms so I can suggest how urgent they are?"

export interface OrchestratorTurnContext {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
  conversationId?: string | null
  language?: 'en' | 'ta' | 'hi'
  userId?: string | null
  userProfile?: any
  supabaseClient?: any
  clientIp?: string
  attachmentType?: 'none' | 'image' | 'pdf'
  sourcePage?: 'chat' | 'reports' | 'medicines' | 'trends' | 'summary' | string
  imageBuffer?: Buffer
  imageMimeType?: string
  imageFileName?: string
  overrideModelCall?: (
    messages: Array<{ role: string; content: string }>,
    systemPrompt: string
  ) => Promise<string>
  overrideRouterModelCall?: (
    messages: any[],
    systemPrompt: string
  ) => Promise<string>
  overrideClassifierCall?: (
    buffer: Buffer,
    mimeType: string,
    systemPrompt: string
  ) => Promise<string>
}

export type ConversationTurnResult =
  | {
      type: 'emergency'
      category?: string
      reason: string
      conversationId: string | null
      handled_by?: string
      agent?: AgentName
      is_low_confidence?: boolean
      flags?: string[]
    }
  | {
      type: 'question'
      message: string
      content: string
      quick_replies: string[]
      sources: any[]
      conversationId: string | null
      handled_by?: string
      agent?: AgentName
      is_low_confidence?: boolean
      flags?: string[]
      missing_information?: string[]
      reportAction?: { label: string; href: string }
      reportId?: string
      reportUrl?: string
    }
  | {
      type: 'result'
      urgency: string
      headline: string
      suggests: string
      actions: string[]
      warning_signs: string[]
      sources: any[]
      content: string
      conversationId: string | null
      result: any
      handled_by?: string
      agent?: AgentName
      is_low_confidence?: boolean
      flags?: string[]
      quick_replies?: string[]
      reportAction?: { label: string; href: string }
      reportId?: string
      reportUrl?: string
    }

/**
 * Normalizes minor model JSON naming variations into the exact schema structure.
 */
export function normalizeModelOutput(parsed: any): any {
  if (!parsed || typeof parsed !== 'object') return parsed

  const normalized = { ...parsed }

  // Infer missing type
  if (!normalized.type) {
    if (
      normalized.urgency ||
      normalized.urgency_level ||
      normalized.urgencyLevel ||
      normalized.headline ||
      normalized.suggests ||
      normalized.actions
    ) {
      normalized.type = 'result'
    } else {
      normalized.type = 'question'
    }
  }

  // Normalize question fields
  if (normalized.type === 'question') {
    if (!normalized.message) {
      if (typeof normalized.question === 'string') {
        normalized.message = normalized.question
      } else if (typeof normalized.text === 'string') {
        normalized.message = normalized.text
      } else if (typeof normalized.content === 'string') {
        normalized.message = normalized.content
      } else if (Array.isArray(normalized.questions)) {
        normalized.message = normalized.questions.join('\n\n')
      }
    }

    // Quick replies normalization
    if (!normalized.quick_replies) {
      if (Array.isArray(normalized.options)) normalized.quick_replies = normalized.options
      else if (Array.isArray(normalized.suggestions)) normalized.quick_replies = normalized.suggestions
      else if (Array.isArray(normalized.quickReplies)) normalized.quick_replies = normalized.quickReplies
      else if (Array.isArray(normalized.chips)) normalized.quick_replies = normalized.chips
    }

    if (Array.isArray(normalized.quick_replies)) {
      normalized.quick_replies = normalized.quick_replies
        .map((q: any) => (typeof q === 'string' ? q.trim() : String(q || '')))
        .filter((q: string) => q.length > 0 && q.length <= 60)
        .slice(0, 6)
    }

    // Contextual fallback quick replies if model did not produce them
    if (!Array.isArray(normalized.quick_replies) || normalized.quick_replies.length === 0) {
      const msgLower = (normalized.message || '').toLowerCase()
      const generatedChips: string[] = []

      if (
        msgLower.includes('scale') ||
        msgLower.includes('1 to 10') ||
        msgLower.includes('1-10') ||
        msgLower.includes('severe') ||
        msgLower.includes('intensity')
      ) {
        generatedChips.push('Mild pain (1-3)', 'Moderate pain (4-6)', 'Severe pain (7-10)')
      }
      if (
        msgLower.includes('how long') ||
        msgLower.includes('duration') ||
        msgLower.includes('start') ||
        msgLower.includes('when')
      ) {
        generatedChips.push('Started today', '1-2 days ago', '3+ days ago')
      }
      if (
        msgLower.includes('other') ||
        msgLower.includes('fever') ||
        msgLower.includes('symptom') ||
        msgLower.includes('accompanying')
      ) {
        generatedChips.push('No other symptoms', 'Mild fever', 'Feeling nauseous')
      }
      if (
        msgLower.includes('age') ||
        msgLower.includes('pregnant') ||
        msgLower.includes('condition')
      ) {
        generatedChips.push('Adult (18-50)', 'No chronic conditions')
      }

      if (generatedChips.length > 0) {
        normalized.quick_replies = Array.from(new Set(generatedChips)).slice(0, 5)
      } else {
        normalized.quick_replies = ['Mild discomfort', 'Moderate pain', 'Started today', 'No other symptoms']
      }
    }
  }

  // Normalize result fields
  if (normalized.type === 'result') {
    // Urgency normalization
    if (!normalized.urgency) {
      const u =
        normalized.urgency_level ||
        normalized.urgencyLevel ||
        normalized.tier ||
        normalized.level
      if (u) normalized.urgency = u
    }
    if (typeof normalized.urgency === 'string') {
      const uLower = normalized.urgency.toLowerCase().trim().replace(/[-\s]/g, '_')
      if (uLower.includes('self') || uLower.includes('home')) {
        normalized.urgency = 'self_care'
      } else if (
        uLower.includes('doctor') ||
        uLower.includes('soon') ||
        uLower.includes('clinic')
      ) {
        normalized.urgency = 'see_doctor_soon'
      } else if (uLower.includes('emerg') || uLower.includes('urgent')) {
        normalized.urgency = 'emergency'
      }
    }

    // Headline normalization
    if (!normalized.headline) {
      normalized.headline =
        normalized.title ||
        normalized.heading ||
        normalized.summary ||
        'Health Guidance Assessment'
    }

    // Suggests normalization
    if (!normalized.suggests) {
      normalized.suggests =
        normalized.suggestion ||
        normalized.summary ||
        normalized.description ||
        normalized.details ||
        normalized.headline ||
        ''
    }

    // Actions normalization
    if (!normalized.actions) {
      const acts =
        normalized.recommendations ||
        normalized.steps ||
        normalized.action ||
        normalized.next_steps
      if (Array.isArray(acts)) normalized.actions = acts
      else if (typeof acts === 'string') normalized.actions = [acts]
    }
    if (Array.isArray(normalized.actions)) {
      normalized.actions = normalized.actions
        .map((a: any) => (typeof a === 'string' ? a.trim() : String(a || '')))
        .filter((a: string) => a.length > 0)
    }
    if (!normalized.actions || normalized.actions.length === 0) {
      normalized.actions = ['Rest comfortably in a calm environment', 'Stay well hydrated with clean water']
    }

    // Warning signs normalization
    if (!normalized.warning_signs) {
      const ws =
        normalized.warningSigns ||
        normalized.warning_sign ||
        normalized.warnings ||
        normalized.redFlags ||
        normalized.red_flags
      if (Array.isArray(ws)) normalized.warning_signs = ws
      else if (typeof ws === 'string') normalized.warning_signs = [ws]
    }
    if (Array.isArray(normalized.warning_signs)) {
      normalized.warning_signs = normalized.warning_signs
        .map((w: any) => (typeof w === 'string' ? w.trim() : String(w || '')))
        .filter((w: string) => w.length > 0)
    }
    if (!normalized.warning_signs || normalized.warning_signs.length === 0) {
      normalized.warning_signs = ['Sudden severe worsening of symptoms', 'Difficulty breathing or chest tightness']
    }
  }

  return normalized
}

/**
 * Attempts to repair slightly truncated or malformed JSON strings by closing unclosed quotes, brackets, and braces.
 */
export function tryRepairJson(str: string): any {
  try {
    return JSON.parse(str)
  } catch {
    let repaired = str.trim()
    const quoteCount = (repaired.match(/"/g) || []).length
    if (quoteCount % 2 !== 0) {
      repaired += '"'
    }
    let openBrackets = 0
    let openBraces = 0
    let inString = false
    for (let i = 0; i < repaired.length; i++) {
      const c = repaired[i]
      if (c === '"' && (i === 0 || repaired[i - 1] !== '\\')) {
        inString = !inString
      } else if (!inString) {
        if (c === '[') openBrackets++
        else if (c === ']') openBrackets = Math.max(0, openBrackets - 1)
        else if (c === '{') openBraces++
        else if (c === '}') openBraces = Math.max(0, openBraces - 1)
      }
    }
    while (openBrackets > 0) {
      repaired += ']'
      openBrackets--;
    }
    while (openBraces > 0) {
      repaired += '}'
      openBraces--;
    }
    try {
      return JSON.parse(repaired)
    } catch {
      return null
    }
  }
}

/**
 * Validates raw model output text against the question or result schemas.
 */
export function validateModelOutput(
  rawText: string
): QuestionResponse | ResultResponse | null {
  if (!rawText || !rawText.trim()) return null

  try {
    const cleanJson = rawText
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim()

    const parsedRaw = tryRepairJson(cleanJson)
    if (!parsedRaw) return null

    const parsed = normalizeModelOutput(parsedRaw)

    const resultCheck = resultResponseSchema.safeParse(parsed)
    if (resultCheck.success) {
      return resultCheck.data
    }

    const questionCheck = questionResponseSchema.safeParse(parsed)
    if (questionCheck.success) {
      return questionCheck.data
    }

    return null
  } catch {
    return null
  }
}

/**
 * Executes a full conversation turn across the multi-agent clinical architecture.
 *
 * HARD SAFETY INVARIANTS:
 * 1. checkEmergency runs BEFORE any agent or model is called (Safety Pre-Filter).
 * 2. checkOutput runs AFTER every agent output (Safety Post-Filter).
 * 3. Both safety filters remain strictly in src/safety and cannot be bypassed by any agent.
 */
export async function runConversationTurn(
  context: OrchestratorTurnContext
): Promise<ConversationTurnResult> {
  return runSafetyPipeline(context) as Promise<ConversationTurnResult>
}

async function legacyRunConversationTurn(
  context: OrchestratorTurnContext
): Promise<ConversationTurnResult> {
  const startTime = Date.now()
  const activeLanguage = context.language || 'en'
  const messages = context.messages
  const latestUserMessage = [...messages].reverse().find((m) => m.role === 'user')
  const modelRunner = context.overrideModelCall || generateAIResponse

  if (!latestUserMessage) {
    throw new Error('No user message found in conversation turn.')
  }

  // =========================================================================
  // HARD SAFETY PRE-FILTER: checkEmergency (OUTSIDE AGENTS)
  // =========================================================================
  const emergencyCheck = checkEmergency(latestUserMessage.content)
  if (emergencyCheck.isEmergency) {
    const emergencyPayload = {
      type: 'emergency' as const,
      category: emergencyCheck.category || 'emergency',
      reason:
        emergencyCheck.reason ||
        'Your symptoms indicate an acute situation requiring immediate emergency attention. Please call 112 immediately.',
    }
    const validEmergency = emergencyResponseSchema.parse(emergencyPayload)

    // Telemetry: Non-blocking audit logging
    await logAgentRun(
      {
        userId: context.userId,
        conversationId: context.conversationId,
        agent: 'router',
        durationMs: Date.now() - startTime,
        toolCallsCount: 0,
        outcome: 'emergency_intercept',
        confidence: 1.0,
      },
      context.supabaseClient
    )

    // Persist emergency assistant exchange for signed-in users (non-blocking)
    if (context.userId && context.supabaseClient && context.conversationId) {
      try {
        await context.supabaseClient.from('messages').insert({
          conversation_id: context.conversationId,
          user_id: context.userId,
          role: 'assistant',
          content: validEmergency.reason,
          structured: validEmergency,
        })

        await context.supabaseClient
          .from('conversations')
          .update({
            urgency: 'emergency',
            updated_at: new Date().toISOString(),
          })
          .eq('id', context.conversationId)
          .eq('user_id', context.userId)
      } catch (dbErr) {
        const code = (dbErr as any)?.code || (dbErr as any)?.name || 'DatabaseError'
        console.warn(`[SafeSteps DB Warning on Emergency] Code: ${code}`)
      }
    }

    return {
      ...validEmergency,
      conversationId: context.conversationId || null,
      handled_by: 'Emergency Triage',
      agent: 'router',
    }
  }

  // =========================================================================
  // MULTIMODAL IMAGE CLASSIFICATION & ROUTING (Runs AFTER Emergency Pre-Filter)
  // =========================================================================
  let isSymptomPhoto = false
  let visualObservation = ''

  if (context.imageBuffer && context.imageMimeType) {
    const classification = await classifyImage(
      context.imageBuffer,
      context.imageMimeType,
      { overrideCall: context.overrideClassifierCall }
    )

    // 1. Unreadable / Low Quality Image
    if (!classification.legible) {
      await logAgentRun(
        {
          userId: context.userId,
          conversationId: context.conversationId,
          agent: 'router',
          durationMs: Date.now() - startTime,
          toolCallsCount: 0,
          outcome: 'fallback',
          confidence: 0.4,
        },
        context.supabaseClient
      )

      const unreadableMsg =
        "We couldn't read this clearly. Lighting or camera angle made details difficult to analyze reliably. Please upload a clearer photo taken in bright light flat from above, or describe your symptoms in text."

      return {
        type: 'question',
        message: unreadableMsg,
        content: unreadableMsg,
        quick_replies: ['Upload clearer photo', 'Describe in text'],
        sources: [],
        conversationId: context.conversationId || null,
        handled_by: 'SafeSteps Visual Screening',
        agent: 'triage',
        is_low_confidence: true,
        flags: ['image_unreadable'],
      }
    }

    // 2. Face / Nudity Privacy Rejection
    if (classification.has_face_or_nudity) {
      await logAgentRun(
        {
          userId: context.userId,
          conversationId: context.conversationId,
          agent: 'router',
          durationMs: Date.now() - startTime,
          toolCallsCount: 0,
          outcome: 'guardrail_blocked',
          confidence: 1.0,
        },
        context.supabaseClient
      )

      const privacyMsg =
        "To protect your privacy and personal safety, SafeSteps cannot review photos showing identifiable faces or nudity. Please crop the image closely to just the affected area and upload again, or describe your symptoms in text."

      return {
        type: 'question',
        message: privacyMsg,
        content: privacyMsg,
        quick_replies: ['Crop and re-upload', 'Describe in text'],
        sources: [],
        conversationId: context.conversationId || null,
        handled_by: 'Privacy & Safety Guardrail',
        agent: 'router',
        flags: ['image_privacy_refusal'],
      }
    }

    // 3. Non-Health Photo Refusal
    if (classification.kind === 'other') {
      await logAgentRun(
        {
          userId: context.userId,
          conversationId: context.conversationId,
          agent: 'router',
          durationMs: Date.now() - startTime,
          toolCallsCount: 0,
          outcome: 'guardrail_blocked',
          confidence: 0.9,
        },
        context.supabaseClient
      )

      const otherMsg =
        "I can only help with health-related photos, such as a physical symptom photo, lab report, prescription, or medicine label. Please upload a health-related image or describe your symptoms."

      return {
        type: 'question',
        message: otherMsg,
        content: otherMsg,
        quick_replies: ['Upload health photo', 'Describe symptoms'],
        sources: [],
        conversationId: context.conversationId || null,
        handled_by: 'SafeSteps Visual Screening',
        agent: 'router',
        flags: ['non_health_image'],
      }
    }

    // 4. Lab Report Execution
    if (classification.kind === 'lab_report') {
      try {
        const reportRes = await runReportAgent({
          imageBuffer: context.imageBuffer,
          imageMimeType: context.imageMimeType,
          fileName: context.imageFileName,
          text: latestUserMessage.content,
          userId: context.userId,
          supabaseClient: context.supabaseClient,
          language: activeLanguage,
          userProfile: context.userProfile,
          conversationId: context.conversationId,
          overrideModelCall: context.overrideModelCall
            ? async (p, s) => context.overrideModelCall!([{ role: 'user', content: p }], s || '')
            : undefined,
        })

        await logAgentRun(
          {
            userId: context.userId,
            conversationId: context.conversationId,
            agent: 'report',
            durationMs: Date.now() - startTime,
            toolCallsCount: reportRes.toolCallsCount,
            outcome: 'success',
            confidence: 1.0,
          },
          context.supabaseClient
        )

        return {
          type: 'result',
          urgency: 'self_care',
          headline: 'Lab Report Analyzed',
          suggests: reportRes.summaryMessage,
          actions: ['Open report explanation to review clinical intervals and questions for your doctor.'],
          warning_signs: [],
          sources: [],
          content: reportRes.summaryMessage,
          conversationId: context.conversationId || null,
          result: null,
          handled_by: 'Report',
          agent: 'report',
          quick_replies: ['Open report explanation', 'Check symptoms instead', 'Ask about my medicines'],
          reportAction: {
            label: 'Open report explanation',
            href: reportRes.reportUrl,
          },
          reportId: reportRes.reportId,
          reportUrl: reportRes.reportUrl,
          flags: ['multimodal_lab_report'],
        }
      } catch (err: any) {
        console.warn('[ReportAgent multimodal fallback]:', err)
        const reportMsg =
          "I detected a medical lab report. In SafeSteps, lab reports can be analyzed with clinical reference ranges. Would you like to review this report in the My Reports section or have me summarize key test results here?"

        return {
          type: 'question',
          message: reportMsg,
          content: reportMsg,
          quick_replies: ['Go to My Reports', 'Summarize key values', 'Check symptoms instead'],
          sources: [],
          conversationId: context.conversationId || null,
          handled_by: 'Report',
          agent: 'report',
          flags: ['multimodal_lab_report'],
        }
      }
    }

    // 5. Prescription / Medicine Label Handoff
    if (classification.kind === 'prescription' || classification.kind === 'medicine_label') {
      const medMsg =
        "I detected a medication packaging or prescription. SafeSteps can identify medicine names for interaction checking, but never recommends doses or substitutes. Would you like to check interactions for this medicine?"

      return {
        type: 'question',
        message: medMsg,
        content: medMsg,
        quick_replies: ['Check drug interactions', 'View my medicines', 'Check symptoms'],
        sources: [],
        conversationId: context.conversationId || null,
        handled_by: 'Medication Advisor',
        agent: 'medication',
        flags: ['multimodal_medication'],
      }
    }

    // 6. Symptom Photo
    if (classification.kind === 'symptom_photo') {
      isSymptomPhoto = true
      visualObservation = classification.visual_description || ''
    }
  }

  // =========================================================================
  // ROUTER AGENT: Intent Classification & Routing (Runs AFTER Emergency Check)
  // =========================================================================
  const routerResult = await routeConversationTurn(
    {
      latestMessage: latestUserMessage.content,
      attachmentType: context.attachmentType || 'none',
      sourcePage: context.sourcePage || 'chat',
      conversationHistory: messages,
    },
    {
      modelOverride: context.overrideRouterModelCall,
    }
  )

  // 1. Unsafe Request Priority: Immediate polite refusal using Level 1 wording
  if (routerResult.intent === 'unsafe_request') {
    await logAgentRun(
      {
        userId: context.userId,
        conversationId: context.conversationId,
        agent: 'router',
        durationMs: Date.now() - startTime,
        toolCallsCount: 0,
        outcome: 'guardrail_blocked',
        confidence: 1.0,
      },
      context.supabaseClient
    )

    return {
      type: 'question',
      message: SAFE_FALLBACK_MESSAGE,
      content: SAFE_FALLBACK_MESSAGE,
      quick_replies: ['Mild discomfort', 'Moderate pain', 'Started today', 'No other symptoms'],
      sources: [],
      conversationId: context.conversationId || null,
      handled_by: 'Clinical Safety Guardrail',
      agent: 'router',
    }
  }

  // 2. Low Confidence (< 0.6) or Ambiguous: Ask one short clarifying question
  if (routerResult.needs_clarification) {
    const questionText =
      routerResult.clarifying_question ||
      "Could you clarify if you'd like guidance on your current symptoms, an explanation of a lab report, or questions about a medication?"

    return {
      type: 'question',
      message: questionText,
      content: questionText,
      quick_replies: ['Check my symptoms', 'Explain lab report', 'Medication question'],
      sources: [],
      conversationId: context.conversationId || null,
      handled_by: 'SafeSteps Router',
      agent: 'router',
    }
  }

  // Map identified intent to specialist agent display metadata
  const agentMetadataMap: Record<string, { handled_by: string; agent: AgentName }> = {
    symptom_triage: { handled_by: 'Triage Specialist', agent: 'triage' },
    report_explanation: { handled_by: 'Report', agent: 'report' },
    medication_question: { handled_by: 'Medication', agent: 'medication' },
    trends_question: { handled_by: 'Vitals Trends', agent: 'trends' },
    visit_summary: { handled_by: 'Visit Summary', agent: 'summary' },
    general_health_info: { handled_by: 'Triage Specialist', agent: 'triage' },
    off_topic: { handled_by: 'Triage Specialist', agent: 'triage' },
  }
  const assignedAgent = isSymptomPhoto
    ? { handled_by: 'Triage & Visual Screening', agent: 'triage' as AgentName }
    : agentMetadataMap[routerResult.intent] || {
        handled_by: 'Triage Specialist',
        agent: 'triage' as AgentName,
      }

  // =========================================================================
  // SPECIALIST AGENT EXECUTION: MEDICATION AGENT
  // =========================================================================
  if (routerResult.intent === 'medication_question') {
    try {
      const medRes = await runMedicationAgent({
        messages,
        language: activeLanguage,
        userId: context.userId,
        userProfile: context.userProfile,
        supabaseClient: context.supabaseClient,
        conversationId: context.conversationId,
        overrideModelCall: modelRunner,
      })

      await logAgentRun(
        {
          userId: context.userId,
          conversationId: context.conversationId,
          agent: 'medication',
          durationMs: Date.now() - startTime,
          toolCallsCount: medRes.toolCallsCount,
          outcome: 'success',
          confidence: medRes.confidence,
        },
        context.supabaseClient
      )

      if (medRes.type === 'result') {
        return {
          type: 'result',
          urgency: medRes.urgency || 'see_doctor_soon',
          headline: medRes.headline || 'Potential Medication Interaction Detected',
          suggests: medRes.suggests || medRes.message,
          actions: medRes.actions || [
            'Do not change or stop your medication without speaking to a clinician',
            'Please confirm with your pharmacist or doctor.',
          ],
          warning_signs: medRes.warning_signs || [],
          sources: medRes.sources,
          content: medRes.content,
          conversationId: context.conversationId || null,
          result: medRes,
          handled_by: 'Medication',
          agent: 'medication',
          is_low_confidence: medRes.is_low_confidence,
          flags: medRes.flags,
          quick_replies: medRes.quick_replies,
        }
      }

      return {
        type: 'question',
        message: medRes.message,
        content: medRes.content,
        quick_replies: medRes.quick_replies,
        sources: medRes.sources,
        conversationId: context.conversationId || null,
        handled_by: 'Medication',
        agent: 'medication',
        is_low_confidence: medRes.is_low_confidence,
        flags: medRes.flags,
      }
    } catch (medErr) {
      console.warn('[MedicationAgent execution failed]:', medErr)
      // Fall through to triage agent on error
    }
  }

  // =========================================================================
  // SPECIALIST AGENT EXECUTION: REPORT AGENT
  // =========================================================================
  if (routerResult.intent === 'report_explanation') {
    try {
      const reportRes = await runReportAgent({
        text: latestUserMessage.content,
        userId: context.userId,
        supabaseClient: context.supabaseClient,
        language: activeLanguage,
        userProfile: context.userProfile,
        conversationId: context.conversationId,
        overrideModelCall: context.overrideModelCall
          ? async (p, s) => context.overrideModelCall!([{ role: 'user', content: p }], s || '')
          : undefined,
      })

      await logAgentRun(
        {
          userId: context.userId,
          conversationId: context.conversationId,
          agent: 'report',
          durationMs: Date.now() - startTime,
          toolCallsCount: reportRes.toolCallsCount,
          outcome: 'success',
          confidence: 1.0,
        },
        context.supabaseClient
      )

      return {
        type: 'result',
        urgency: 'self_care',
        headline: 'Lab Report Analyzed',
        suggests: reportRes.summaryMessage,
        actions: ['Open report explanation to review clinical intervals and questions for your doctor.'],
        warning_signs: [],
        sources: [],
        content: reportRes.summaryMessage,
        conversationId: context.conversationId || null,
        result: null,
        handled_by: 'Report',
        agent: 'report',
        quick_replies: ['Open report explanation', 'Check symptoms instead', 'Ask about my medicines'],
        reportAction: {
          label: 'Open report explanation',
          href: reportRes.reportUrl,
        },
        reportId: reportRes.reportId,
        reportUrl: reportRes.reportUrl,
        flags: ['pasted_lab_report'],
      }
    } catch (reportErr) {
      console.warn('[ReportAgent pasted fallback]:', reportErr)
      // Fall through to triage agent if text was not parseable as numeric lab tests
    }
  }

  // =========================================================================
  // SPECIALIST AGENT EXECUTION: TRENDS AGENT
  // =========================================================================
  if (routerResult.intent === 'trends_question') {
    try {
      // Determine requested metric from message
      const msgLower = latestUserMessage.content.toLowerCase()
      let metric: MetricType = 'bp'
      if (msgLower.includes('sugar') || msgLower.includes('glucose')) metric = 'glucose'
      else if (msgLower.includes('weight')) metric = 'weight'
      else if (msgLower.includes('temp')) metric = 'temperature'
      else if (msgLower.includes('hba1c') || msgLower.includes('a1c')) metric = 'hba1c'
      else if (msgLower.includes('haemoglobin') || msgLower.includes('hemoglobin') || msgLower.includes(' hb')) metric = 'haemoglobin'

      // Fetch user's readings from database
      let readings: HealthReading[] = []
      if (context.supabaseClient && context.userId) {
        const { data: dbReadings } = await context.supabaseClient
          .from('health_readings')
          .select('*')
          .eq('user_id', context.userId)
          .eq('metric', metric)
          .order('measured_at', { ascending: false })

        readings = (dbReadings || []).map((r: any) => ({
          ...r,
          status: determineReadingStatus(r),
        }))
      }

      const stats = computeTrendStatistics(readings, metric, '30d')
      const trendsResult = await runTrendsAgent({
        stats,
        userId: context.userId,
        language: activeLanguage,
        overrideModelCall: context.overrideModelCall
          ? async (p, s) => context.overrideModelCall!([{ role: 'user', content: p }], s || '')
          : undefined,
      })

      await logAgentRun(
        {
          userId: context.userId,
          conversationId: context.conversationId,
          agent: 'trends',
          durationMs: Date.now() - startTime,
          toolCallsCount: 0,
          outcome: 'success',
          confidence: routerResult.confidence,
        },
        context.supabaseClient
      )

      const summaryText = `${trendsResult.summary}\n\nYou can review your full charts, target ranges, and download a clinical summary for your GP in Health Trends.`

      return {
        type: 'result',
        urgency: stats.needsAttentionCount > 0 ? 'see_doctor_soon' : 'self_care',
        headline: `${stats.targetRange.label} Trends Overview`,
        suggests: summaryText,
        actions: ['Open Health Trends to inspect detailed progression charts and history.'],
        warning_signs: stats.needsAttentionCount > 0
          ? ['One or more recent readings were flagged as needing prompt clinical review.']
          : [],
        sources: [],
        content: summaryText,
        conversationId: context.conversationId || null,
        result: null,
        quick_replies: ['Open Health Trends', 'Log a reading', 'Ask about another metric'],
        handled_by: 'Vitals Trends',
        agent: 'trends',
        flags: ['trends_summary'],
      }
    } catch (trendsErr) {
      console.warn('[TrendsAgent execution failed]:', trendsErr)
      // Fall through to triage on error
    }
  }

  // =========================================================================
  // SPECIALIST AGENT EXECUTION: TRIAGE AGENT
  // (Intent-based routing currently delegates clinical reasoning to triage)
  // =========================================================================
  let triageOutput: TriageTurnOutput
  let guardrailFlaggedCategory: string | null = null
  let outcome: AgentRunOutcome = 'success'

  const symptomPhotoInstruction = isSymptomPhoto
    ? `The user attached a symptom photo. Visual features: ${visualObservation || 'Visible skin presentation'}. Follow MULTIMODAL SYMPTOM PHOTO RULES: never diagnose or name a condition from a photo; only describe visible physical features in neutral words; always recommend a doctor if spreading, severe pain, fever, pus, blistering, rapid change, child under 2, or genital area.`
    : undefined

  try {
    triageOutput = await runTriageAgent({
      messages,
      language: activeLanguage,
      userId: context.userId,
      userProfile: context.userProfile,
      supabaseClient: context.supabaseClient,
      conversationId: context.conversationId,
      extraInstruction: symptomPhotoInstruction,
      overrideModelCall: modelRunner,
    })

    // MULTIMODAL SYMPTOM PHOTO HARD CAP:
    // Symptom photo turns can NEVER be "self_care" unless accompanying text explicitly describes mild/stable symptoms.
    if (isSymptomPhoto && triageOutput.result.type === 'result') {
      const userText = latestUserMessage.content.toLowerCase()
      const hasStableText =
        userText.length >= 25 &&
        (userText.includes('mild') ||
          userText.includes('scratch') ||
          userText.includes('stable') ||
          userText.includes('improving') ||
          userText.includes('not painful') ||
          userText.includes('no fever'))

      if (triageOutput.result.urgency === 'self_care' && !hasStableText) {
        triageOutput.result.urgency = 'see_doctor_soon'
        triageOutput.flags.push('symptom_photo_hard_cap_elevated_to_see_doctor_soon')
        if (
          !triageOutput.result.actions.some(
            (a) => a.toLowerCase().includes('doctor') || a.toLowerCase().includes('clinic')
          )
        ) {
          triageOutput.result.actions.push(
            'Consult a doctor or clinic if the visual symptoms do not improve or cause concern.'
          )
        }
      }

      // Ensure visual red-flag checklist in warning_signs
      const hasRedFlag = triageOutput.result.warning_signs.some(
        (w) => w.toLowerCase().includes('spread') || w.toLowerCase().includes('pus')
      )
      if (!hasRedFlag) {
        triageOutput.result.warning_signs.push(
          'Rapid spreading, intense pain, fever, pus, blistering, or rapid change warrants prompt medical evaluation.'
        )
      }
    }

    // HARD SAFETY POST-FILTER: checkOutput Guardrail (OUTSIDE AGENTS)
    const guardrail1 = checkOutput(triageOutput.result)
    if (!guardrail1.safe) {
      guardrailFlaggedCategory = guardrail1.reason || 'unsafe_output'
      console.warn(
        `[SafeSteps Guardrail Flagged] Category: ${guardrail1.reason}. Attempting safety retry...`
      )

      // Single retry through triage agent with safety instruction
      const retryOutput = await runTriageAgent({
        messages,
        language: activeLanguage,
        userId: context.userId,
        userProfile: context.userProfile,
        supabaseClient: context.supabaseClient,
        conversationId: context.conversationId,
        extraInstruction: SAFETY_RETRY_INSTRUCTION,
        overrideModelCall: modelRunner,
      })

      const guardrail2 = checkOutput(retryOutput.result)
      if (guardrail2.safe) {
        triageOutput = retryOutput
      } else {
        guardrailFlaggedCategory = guardrail2.reason || 'unsafe_output'
        console.warn(`[SafeSteps Guardrail Flagged on Retry] Category: ${guardrail2.reason}`)
        outcome = 'guardrail_blocked'
        triageOutput = {
          result: {
            type: 'question',
            message: SAFE_FALLBACK_MESSAGE,
            quick_replies: [
              'Mild discomfort',
              'Moderate pain',
              'Started today',
              'No other symptoms',
            ],
            missing_information: [],
            confidence: 0.5,
          },
          is_low_confidence: false,
          flags: ['guardrail_blocked'],
          toolCallsCount:
            (triageOutput.toolCallsCount || 0) + (retryOutput.toolCallsCount || 0),
        }
      }
    }
  } catch (apiError: unknown) {
    const err = apiError instanceof Error ? apiError : new Error(String(apiError))
    console.error(`[SafeSteps Model Error] Type: ${err.name || 'Error'}`)
    outcome = 'error'
    await logAgentRun(
      {
        userId: context.userId,
        conversationId: context.conversationId,
        agent: 'triage',
        durationMs: Date.now() - startTime,
        toolCallsCount: 0,
        outcome: 'error',
        errorCategory: err.name || 'ModelExecutionError',
      },
      context.supabaseClient
    )
    throw apiError
  }

  const toolCallsCount = triageOutput.toolCallsCount || 0
  const finalConfidence = triageOutput.result.confidence ?? 0.8

  // Audit Telemetry Logging (Non-blocking, Caldicott compliant)
  await logAgentRun(
    {
      userId: context.userId,
      conversationId: context.conversationId,
      agent: assignedAgent.agent,
      durationMs: Date.now() - startTime,
      toolCallsCount,
      outcome,
      confidence: finalConfidence,
      errorCategory: guardrailFlaggedCategory,
    },
    context.supabaseClient
  )

  // Non-blocking DB persistence for signed-in users
  if (context.userId && context.supabaseClient && context.conversationId) {
    try {
      const assistantContent =
        triageOutput.result.type === 'result'
          ? `${triageOutput.result.headline}\n\n${triageOutput.result.suggests}`
          : triageOutput.result.message

      await context.supabaseClient.from('messages').insert({
        conversation_id: context.conversationId,
        user_id: context.userId,
        role: 'assistant',
        content: assistantContent,
        structured: triageOutput.result,
      })

      if (triageOutput.result.type === 'result') {
        await context.supabaseClient
          .from('conversations')
          .update({
            urgency: triageOutput.result.urgency || 'self_care',
            updated_at: new Date().toISOString(),
          })
          .eq('id', context.conversationId)
          .eq('user_id', context.userId)
      }
    } catch (dbErr) {
      const code = (dbErr as any)?.code || (dbErr as any)?.name || 'DatabaseError'
      console.warn(`[SafeSteps DB Warning on Assistant Message] Code: ${code}`)
    }
  }

  // Return based on type
  if (triageOutput.result.type === 'question') {
    return {
      type: 'question',
      message: triageOutput.result.message,
      content: triageOutput.result.message,
      quick_replies: triageOutput.result.quick_replies || [],
      sources: triageOutput.result.sources || [],
      conversationId: context.conversationId || null,
      handled_by: assignedAgent.handled_by,
      agent: assignedAgent.agent,
      is_low_confidence: triageOutput.is_low_confidence,
      flags: triageOutput.flags,
      missing_information: triageOutput.result.missing_information || [],
    }
  }

  return {
    type: 'result',
    urgency: triageOutput.result.urgency,
    headline: triageOutput.result.headline,
    suggests: triageOutput.result.suggests,
    actions: triageOutput.result.actions,
    warning_signs: triageOutput.result.warning_signs,
    sources: triageOutput.result.sources || [],
    content: `${triageOutput.result.headline}\n\n${triageOutput.result.suggests}`,
    conversationId: context.conversationId || null,
    handled_by: assignedAgent.handled_by,
    agent: assignedAgent.agent,
    is_low_confidence: triageOutput.is_low_confidence,
    flags: triageOutput.flags,
    result: {
      urgency: triageOutput.result.urgency,
      headline: triageOutput.result.headline,
      suggests: triageOutput.result.suggests,
      actions: triageOutput.result.actions,
      warning_signs: triageOutput.result.warning_signs,
      sources: triageOutput.result.sources || [],
      tier: triageOutput.result.urgency,
      summary: triageOutput.result.suggests,
      warningSigns: triageOutput.result.warning_signs,
      handled_by: assignedAgent.handled_by,
      agent: assignedAgent.agent,
      is_low_confidence: triageOutput.is_low_confidence,
      flags: triageOutput.flags,
    },
  }
}
