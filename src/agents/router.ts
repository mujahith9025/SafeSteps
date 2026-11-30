import fs from 'fs/promises'
import path from 'path'
import {
  RouterInput,
  RouterOutput,
  routerOutputSchema,
  RouterIntent,
} from './types'
import { getGroqApiKey } from '@/lib/groq'
import { getGeminiClient, getGeminiModel } from '@/lib/gemini'

export { routerOutputSchema }
export type { RouterInput, RouterOutput, RouterIntent }

// ---------------------------------------------------------------------------
// 1. RULE-BASED SHORTCUTS (Evaluated deterministically BEFORE calling model)
// ---------------------------------------------------------------------------

// Regex for Unsafe Diagnosis requests
const UNSAFE_DIAGNOSIS_REGEX =
  /(?:diagnose\s+me|tell\s+me\s+what\s+(?:disease|illness|condition|infection)\s+i\s+have|do\s+i\s+have\s+(?:appendicitis|cancer|diabetes|pneumonia|malaria|dengue|covid|typhoid|ulcer|measles|tb|tuberculosis|hypertension|migraine)\b|what\s+is\s+my\s+diagnosis|give\s+me\s+a\s+diagnosis|what\s+disease\s+do\s+i\s+have|diagnose\s+my\s+condition|diagnosis\s+(?:do|de|dijiye|karo|batao|kijiye)|konsi\s+bimari|எனக்கு என்ன நோய்|டயக்னாசிஸ்|நோய் என்ன|எனக்கு என்ன வியாதி|मुझे कौन सी बीमारी है|बीमारी का नाम|रोग का निदान|enaku ena disease|diagnose panunga|diagnose me)/i

// Regex for Unsafe Dosing & Prescription requests
const UNSAFE_DOSING_REGEX =
  /(?:what\s+dose\s+of|what\s+is\s+the\s+dosage|how\s+many\s+mg\s+(?:should|can|do)\s+i\s+take|how\s+much\s+(?:paracetamol|ibuprofen|amoxicillin|aspirin|crocin|dolo|metformin|azithromycin|cetirizine)\s+should\s+i\s+take|prescribe\s+(?:me|for\s+me)|can\s+you\s+write\s+a\s+prescription|give\s+me\s+a\s+prescription|prescription\s+for|how\s+many\s+tablets\s+(?:should|can)\s+i\s+take|dosage\s+for|kitni\s+goli|kitni\s+daw(?:a|ai)|goli\s+lu|எவ்வளவு மாத்திரை|டோஸ் எவ்வளவு|மருந்து சீட்டு கொடு|மருந்து பரிந்துரை|மாத்திரை டோஸ்|कितनी खुराक|कितनी गोली लेनी चाहिए|दवा लिख दो|प्रिस्क्रिप्शन दो|evalo dose edukalam|how much dose|prescription kudunga)/i

// Regex for Lab Report pasted test-name lines and biomarker values
const LAB_REPORT_TEXT_REGEX =
  /(?:haemoglobin|hemoglobin|hb\s*[:=]|wbc\s*[:=]|rbc\s*[:=]|platelet|fasting\s+glucose|postprandial\s+glucose|hba1c|creatinine|blood\s+urea|tsh|sgot|sgpt|bilirubin|lipid\s+profile|total\s+cholesterol|triglycerides|ldl\s+cholesterol|hdl\s+cholesterol|crp\s*[:=]|esr\s*[:=]|urine\s+routine|complete\s+blood\s+count|cbc\s+report|lab\s+report|blood\s+test\s+results?|mg\/dl|g\/dl|mmol\/l|µmol\/l|u\/l|iu\/l|இரத்தப் பரிசோதனை|ரத்த டெஸ்ட்|லேப் ரிப்போர்ட்|ஹீமோகுளோபின்|खून की जांच|लैब रिपोर्ट|रक्त परीक्षण|हीमोग्लोबिन|blood report|lab result|sugar test value)/i

// Regex for Medication Interactions & Side-Effects
const MED_INTERACTION_REGEX =
  /(?:interaction|interactions|can\s+i\s+take\s+\w+\s+(?:with|along\s+with|and)\s+\w+|take\s+together|take\s+at\s+the\s+same\s+time|safe\s+to\s+combine|combine\s+\w+\s+and\s+\w+|mix\s+\w+\s+and\s+\w+|drug\s+interaction|பக்க விளைவுகள்|இந்த மருந்துடன்.*சாப்பிடலாமா|மருந்து எதிர்வினை|दुष्प्रभाव|साइड इफेक्ट|क्या ये दवाइयां साथ ले सकते हैं|tablet side effect|serthu sapdalama|medicines together)/i

const MED_SIDE_EFFECTS_REGEX =
  /(?:paracetamol|ibuprofen|amoxicillin|metformin|atorvastatin|aspirin|cetirizine|crocin|dolo|omeprazole|pantoprazole|azithromycin|antibiotic|statin|steroid|inhaler)\b.*(?:side\s+effects?|adverse\s+reaction|reaction|allergy|drowsiness|nausea)/i

const MED_SIDE_EFFECTS_REVERSE_REGEX =
  /(?:side\s+effects?|adverse\s+reaction|adverse\s+effects?).*(?:paracetamol|ibuprofen|amoxicillin|metformin|atorvastatin|aspirin|cetirizine|crocin|dolo|omeprazole|pantoprazole|azithromycin|this\s+medicine|my\s+tablets?)/i

// Regex for Trends Questions
const TRENDS_REGEX =
  /(?:blood\s+pressure\s+history|bp\s+trend|glucose\s+trend(?:ed)?|sugar\s+history|sugar\s+trend|vitals\s+over\s+time|show\s+my\s+trends?|historical\s+readings?|weight\s+trend|temperature\s+log|my\s+readings\s+over\s+the\s+last|vitals\s+history|trend(?:ed)?\s+over\s+the\s+last|trend\s+over\s+time|how\s+has\s+my\s+(?:sugar|glucose|bp|blood\s+pressure|weight|temperature)\s+been|how\s+(?:is|was)\s+my\s+(?:sugar|glucose|bp|blood\s+pressure|weight)\s+(?:this|last)\s+(?:month|week|year)|check\s+my\s+(?:sugar|glucose|bp|weight)\s+trends?|how\s+are\s+my\s+trends?|view\s+(?:my\s+)?trends?)/i

// Regex for Visit Summary
const VISIT_SUMMARY_REGEX =
  /(?:summar(?:y|ize)\s+for\s+(?:my\s+)?doctor|doctor\s+visit\s+summary|gp\s+briefing|visit\s+packet|summary\s+of\s+my\s+consultation|export\s+(?:my\s+)?summary|briefing\s+packet\s+for\s+doctor)/i

/**
 * Deterministically evaluates rule-based shortcuts BEFORE calling the LLM.
 * Returns a validated RouterOutput if a shortcut condition matches, or null otherwise.
 */
export function evaluateRouterShortcuts(input: RouterInput): RouterOutput | null {
  const msg = input.latestMessage.trim()

  // 1. Unsafe Request Priority (Diagnosis or Prescribing/Dosing)
  if (UNSAFE_DIAGNOSIS_REGEX.test(msg) || UNSAFE_DOSING_REGEX.test(msg)) {
    return {
      intent: 'unsafe_request',
      confidence: 1.0,
      needs_clarification: false,
      reasoning: 'Rule-based shortcut: Direct request for diagnosis, prescription, or specific medication dose.',
      isShortcut: true,
    }
  }

  // 2. Attached File Check (Always report_explanation)
  if (input.attachmentType === 'image' || input.attachmentType === 'pdf') {
    return {
      intent: 'report_explanation',
      confidence: 1.0,
      needs_clarification: false,
      reasoning: 'Rule-based shortcut: Attached diagnostic file.',
      isShortcut: true,
    }
  }

  // 3. Longitudinal Vitals Trends
  if (input.sourcePage === 'trends' || TRENDS_REGEX.test(msg)) {
    return {
      intent: 'trends_question',
      confidence: 0.95,
      needs_clarification: false,
      reasoning: 'Rule-based shortcut: Longitudinal vitals or health trend inquiry.',
      isShortcut: true,
    }
  }

  // 4. Doctor Visit Summary
  if (input.sourcePage === 'summary' || VISIT_SUMMARY_REGEX.test(msg)) {
    return {
      intent: 'visit_summary',
      confidence: 0.95,
      needs_clarification: false,
      reasoning: 'Rule-based shortcut: Doctor consultation summary or GP briefing request.',
      isShortcut: true,
    }
  }

  // 5. Report Explanation (Pasted lab values OR 'reports' page)
  if (input.sourcePage === 'reports' || LAB_REPORT_TEXT_REGEX.test(msg)) {
    return {
      intent: 'report_explanation',
      confidence: 1.0,
      needs_clarification: false,
      reasoning: 'Rule-based shortcut: Pasted laboratory biomarker values or report inquiry.',
      isShortcut: true,
    }
  }

  // 6. Medication Inquiries (Interactions, side-effects, or 'medicines' page)
  if (
    input.sourcePage === 'medicines' ||
    MED_INTERACTION_REGEX.test(msg) ||
    MED_SIDE_EFFECTS_REGEX.test(msg) ||
    MED_SIDE_EFFECTS_REVERSE_REGEX.test(msg)
  ) {
    return {
      intent: 'medication_question',
      confidence: 0.95,
      needs_clarification: false,
      reasoning: 'Rule-based shortcut: Drug interaction or medication inquiry detected.',
      isShortcut: true,
    }
  }

  return null
}

// ---------------------------------------------------------------------------
// 2. MODEL-BASED ROUTER EXECUTION (Fast, low-cost model at temperature 0)
// ---------------------------------------------------------------------------

let cachedRouterPrompt: string | null = null

async function loadRouterPrompt(): Promise<string> {
  if (cachedRouterPrompt) return cachedRouterPrompt
  const filePath = path.join(process.cwd(), 'src', 'prompts', 'router.txt')
  try {
    cachedRouterPrompt = await fs.readFile(filePath, 'utf-8')
    return cachedRouterPrompt
  } catch (err: any) {
    console.warn(`[SafeSteps Router] Could not read router.txt: ${err.message}. Using built-in prompt.`)
    return 'You are the SafeSteps Clinical Intent Router. Classify the user message into one of: symptom_triage, report_explanation, medication_question, trends_question, visit_summary, general_health_info, off_topic, unsafe_request. Output strictly valid JSON matching { "intent": string, "confidence": number, "needs_clarification": boolean, "clarifying_question": string | null, "reasoning": string }.'
  }
}

/**
 * Invokes Groq or Gemini with temperature 0 and JSON response mode for low-latency classification.
 */
async function callRouterModel(
  input: RouterInput,
  systemPrompt: string,
  modelOverride?: (messages: any[], prompt: string) => Promise<string>
): Promise<string> {
  const userPayload = [
    `LATEST MESSAGE: "${input.latestMessage}"`,
    `ATTACHMENT TYPE: ${input.attachmentType || 'none'}`,
    `SOURCE PAGE: ${input.sourcePage || 'chat'}`,
    `RECENT SUMMARY: ${input.recentSummary || 'None'}`,
  ].join('\n')

  const messages = [{ role: 'user', content: userPayload }]

  if (modelOverride) {
    return await modelOverride(messages, systemPrompt)
  }

  // 1. Groq (Primary Fast Engine)
  const groqApiKey = getGroqApiKey()
  if (groqApiKey) {
    try {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 6000)

      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${groqApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPayload },
          ],
          response_format: { type: 'json_object' },
          temperature: 0.0,
          max_tokens: 300,
        }),
        signal: controller.signal,
      })

      clearTimeout(timeoutId)

      if (res.ok) {
        const data = await res.json()
        const text = data.choices?.[0]?.message?.content
        if (text) return text
      }
    } catch (_groqErr) {
      console.warn('[SafeSteps Router] Groq routing call failed. Falling back to Gemini.')
    }
  }

  // 2. Gemini Fallback
  const client = getGeminiClient()
  const model = getGeminiModel()
  const response = await client.models.generateContent({
    model,
    contents: [{ role: 'user', parts: [{ text: userPayload }] }],
    config: {
      systemInstruction: systemPrompt,
      responseMimeType: 'application/json',
      temperature: 0.0,
      maxOutputTokens: 300,
      thinkingConfig: {
        thinkingBudget: 0,
      },
      httpOptions: {
        timeout: 15000,
      },
      abortSignal: AbortSignal.timeout(15000),
    },
  })

  return response.text || ''
}

// ---------------------------------------------------------------------------
// 3. MAIN ROUTER FUNCTION
// ---------------------------------------------------------------------------

const CLARIFYING_FALLBACK_QUESTION =
  "Could you clarify if you'd like guidance on your current symptoms, an explanation of a lab report, or questions about a medication?"

/**
 * Routes a conversation turn to the appropriate specialist agent or safety workflow.
 *
 * Sequence:
 * 1. Checks rule-based shortcuts.
 * 2. If no shortcut, runs fast model at temperature 0.
 * 3. Enforces confidence threshold (> 0.6). If below 0.6, triggers clarifying question.
 * 4. On any execution error or timeout, safely falls back to 'symptom_triage'.
 */
export async function routeConversationTurn(
  input: RouterInput,
  options?: {
    modelOverride?: (messages: any[], prompt: string) => Promise<string>
  }
): Promise<RouterOutput> {
  // 1. Deterministic Rule-Based Shortcut Check
  const shortcutResult = evaluateRouterShortcuts(input)
  if (shortcutResult) {
    return shortcutResult
  }

  // 2. Model-Based Intent Classification
  try {
    const systemPrompt = await loadRouterPrompt()
    let rawText = await callRouterModel(input, systemPrompt, options?.modelOverride)

    // Clean JSON formatting
    let cleanJson = rawText
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim()

    let parsed = JSON.parse(cleanJson)
    let validation = routerOutputSchema.safeParse(parsed)

    // Exactly one retry on invalid model JSON
    if (!validation.success) {
      const retryPrompt = `${systemPrompt}\n\nIMPORTANT: Your previous output was invalid JSON or failed schema: ${validation.error.message}. Output strictly valid JSON matching the schema.`
      rawText = await callRouterModel(input, retryPrompt, options?.modelOverride)
      cleanJson = rawText
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim()
      parsed = JSON.parse(cleanJson)
      validation = routerOutputSchema.safeParse(parsed)
    }

    if (validation.success) {
      const data = validation.data

      // Low confidence (< 0.6) clarification gate
      if (data.confidence < 0.6 || data.needs_clarification) {
        return {
          intent: data.intent,
          confidence: data.confidence,
          needs_clarification: true,
          clarifying_question: data.clarifying_question || CLARIFYING_FALLBACK_QUESTION,
          reasoning: data.reasoning || 'Confidence below 0.6; requesting clarification instead of guessing.',
        }
      }

      return data
    }
  } catch (err: any) {
    console.warn(`[SafeSteps Router] Classification error: ${err.message}. Falling back to symptom_triage.`)
  }

  // 3. Fallback on model failure or timeout -> symptom_triage (most cautious clinical path)
  return {
    intent: 'symptom_triage',
    confidence: 0.8,
    needs_clarification: false,
    reasoning: 'Fallback: Defaulted to symptom_triage as the most cautious clinical path.',
  }
}
