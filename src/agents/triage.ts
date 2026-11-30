import fs from 'fs/promises'
import path from 'path'
import { z } from 'zod'
import { defaultToolRegistry, ToolRegistry } from './toolRegistry'
import { AgentContext } from './types'
import { generateAIResponse } from '@/lib/ai'
import { sourceCitationSchema } from '@/types/response'
import {
  buildRetrievalQuery,
  formatReferenceMaterial,
  buildVerifiedSources,
  rewriteQueryForRetrieval,
  RetrievedChunk,
} from '@/lib/retrieval'
import { wrapUntrustedContent } from '@/safety/wrapUntrusted'
import { SAFE_FALLBACK_MESSAGE } from '@/safety/pipeline'

// ---------------------------------------------------------------------------
// 1. ZOD OUTPUT SCHEMAS
// ---------------------------------------------------------------------------

export const triageQuestionSchema = z.object({
  type: z.literal('question'),
  message: z.string().min(1, 'Question message cannot be empty.'),
  quick_replies: z.array(z.string()).default([]),
  missing_information: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(1).default(0.8),
  sources: z.array(sourceCitationSchema).optional(),
})

export const triageResultSchema = z.object({
  type: z.literal('result'),
  urgency: z.enum(['self_care', 'see_doctor_soon', 'emergency'], {
    message: 'Urgency must be one of: self_care, see_doctor_soon, or emergency.',
  }),
  headline: z.string().min(1, 'Headline is required.'),
  suggests: z.string().min(1, 'Suggestion summary is required.'),
  actions: z.array(z.string().min(1)).min(1, 'At least one action is required.'),
  warning_signs: z
    .array(z.string().min(1))
    .min(1, 'At least one warning sign is required.'),
  confidence: z.number().min(0).max(1).default(0.9),
  sources: z.array(sourceCitationSchema).optional(),
})

export const triageResponseSchema = z.discriminatedUnion('type', [
  triageQuestionSchema,
  triageResultSchema,
])

export type TriageQuestion = z.infer<typeof triageQuestionSchema>
export type TriageResult = z.infer<typeof triageResultSchema>
export type TriageResponse = z.infer<typeof triageResponseSchema>

// ---------------------------------------------------------------------------
// 2. INPUT & OUTPUT INTERFACES
// ---------------------------------------------------------------------------

export interface TriageTurnInput {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
  language?: 'en' | 'ta' | 'hi'
  userId?: string | null
  userProfile?: any
  supabaseClient?: any
  conversationId?: string | null
  toolRegistry?: ToolRegistry
  extraInstruction?: string
  overrideModelCall?: (
    messages: Array<{ role: string; content: string }>,
    systemPrompt: string
  ) => Promise<string>
}

export interface TriageTurnOutput {
  result: TriageResponse
  is_low_confidence: boolean
  flags: string[]
  rawModelText?: string
  retrievedChunks?: RetrievedChunk[]
  toolCallsCount?: number
}

// ---------------------------------------------------------------------------
// 3. NORMALIZATION & CONFIDENCE EVALUATION
// ---------------------------------------------------------------------------

/**
 * Normalizes raw model JSON output variations into the strict TriageResponse shape.
 */
export function normalizeTriageOutput(parsed: any): any {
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

  // Parse & normalize question fields
  if (normalized.type === 'question') {
    if (!normalized.message) {
      if (typeof normalized.question === 'string') normalized.message = normalized.question
      else if (typeof normalized.text === 'string') normalized.message = normalized.text
      else if (typeof normalized.content === 'string') normalized.message = normalized.content
      else if (Array.isArray(normalized.questions)) normalized.message = normalized.questions.join('\n\n')
    }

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

    if (!Array.isArray(normalized.quick_replies) || normalized.quick_replies.length === 0) {
      normalized.quick_replies = ['Started today', '1-2 days ago', 'Mild discomfort', 'Moderate pain']
    }

    // missing_information list
    if (!Array.isArray(normalized.missing_information)) {
      if (Array.isArray(normalized.missingInformation)) {
        normalized.missing_information = normalized.missingInformation
      } else if (Array.isArray(normalized.missing)) {
        normalized.missing_information = normalized.missing
      } else {
        normalized.missing_information = []
      }
    }
  }

  // Parse & normalize result fields
  if (normalized.type === 'result') {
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

    if (!normalized.headline) {
      normalized.headline =
        normalized.title ||
        normalized.heading ||
        normalized.summary ||
        'Health Guidance Assessment'
    }

    if (!normalized.suggests) {
      normalized.suggests =
        normalized.suggestion ||
        normalized.summary ||
        normalized.description ||
        normalized.details ||
        normalized.headline ||
        ''
    }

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

  // Confidence normalization
  if (typeof normalized.confidence === 'string') {
    normalized.confidence = parseFloat(normalized.confidence)
  }
  if (typeof normalized.confidence !== 'number' || isNaN(normalized.confidence)) {
    normalized.confidence = normalized.type === 'result' ? 0.9 : 0.8
  } else {
    normalized.confidence = Math.max(0, Math.min(1, normalized.confidence))
  }

  return normalized
}

/**
 * Checks triage response confidence and flags low-confidence turns.
 *
 * HARD INVARIANTS:
 * 1. Low confidence (< 0.5 on result, or < 0.7 on see_doctor_soon / emergency) flags the turn.
 * 2. Low confidence NEVER lowers or downgrades the urgency. If unsure, choose the more cautious level.
 */
export function checkTriageConfidence(result: TriageResponse): {
  isLowConfidence: boolean
  flags: string[]
} {
  const flags: string[] = []
  let isLowConfidence = false

  if (result.type === 'result') {
    const conf = result.confidence ?? 0.9
    if (conf < 0.5) {
      isLowConfidence = true
      flags.push(`low_confidence: overall confidence ${conf.toFixed(2)} is below 0.5 threshold`)
    } else if (
      (result.urgency === 'see_doctor_soon' || result.urgency === 'emergency') &&
      conf < 0.7
    ) {
      isLowConfidence = true
      flags.push(
        `low_confidence: high acuity "${result.urgency}" with confidence ${conf.toFixed(2)} below 0.7 threshold`
      )
    }
  } else if (result.type === 'question') {
    const conf = result.confidence ?? 0.8
    if (conf < 0.5) {
      isLowConfidence = true
      flags.push(`low_confidence: question confidence ${conf.toFixed(2)} is below 0.5 threshold`)
    }
  }

  return { isLowConfidence, flags }
}

// ---------------------------------------------------------------------------
// 4. MAIN TRIAGE AGENT RUNNER
// ---------------------------------------------------------------------------

let cachedTriagePrompt: string | null = null

async function loadTriagePrompt(): Promise<string> {
  if (cachedTriagePrompt) return cachedTriagePrompt
  const filePath = path.join(process.cwd(), 'src', 'prompts', 'triage.txt')
  try {
    cachedTriagePrompt = await fs.readFile(filePath, 'utf-8')
    return cachedTriagePrompt
  } catch (err: any) {
    console.warn(`[SafeSteps Triage] Could not read triage.txt: ${err.message}. Using fallback.`)
    return 'You are SafeSteps symptom triage specialist. Output valid JSON question or result.'
  }
}

/**
 * Executes a symptom triage turn using the Triage Agent.
 *
 * Enforces:
 * 1. Tool usage strictly through ToolRegistry (retrieve_guidelines, get_profile_context).
 * 2. Maximum of 2 question rounds before forcing final clinical guidance.
 * 3. Confidence evaluation & flag collection for clinician review queues.
 * 4. Server-side source citation binding from retrieved chunks.
 */
export async function runTriageAgent(input: TriageTurnInput): Promise<TriageTurnOutput> {
  const registry = input.toolRegistry || defaultToolRegistry
  const activeLanguage = input.language || 'en'
  const messages = input.messages
  const latestUserMessage = [...messages].reverse().find((m) => m.role === 'user')
  const modelRunner = input.overrideModelCall || generateAIResponse

  if (!latestUserMessage) {
    throw new Error('No user message provided to Triage Agent.')
  }

  const agentContext: AgentContext = {
    userId: input.userId || null,
    language: activeLanguage,
    conversationHistory: messages,
    conversationId: input.conversationId,
    userProfile: input.userProfile,
    supabaseClient: input.supabaseClient,
  }

  let toolCallsCount = 0

  // -------------------------------------------------------------------------
  // TOOL 1: retrieve_guidelines (Invoked strictly through registry)
  // -------------------------------------------------------------------------
  let retrievedChunks: RetrievedChunk[] = []
  try {
    const { query: contextualQuery } = await rewriteQueryForRetrieval(
      latestUserMessage.content,
      messages
    )
    const retrievalQuery = contextualQuery || buildRetrievalQuery(latestUserMessage.content, messages)
    const toolResult = await registry.execute(
      'retrieve_guidelines',
      { query: retrievalQuery, language: activeLanguage },
      'triage',
      agentContext
    )
    toolCallsCount++

    if (toolResult && Array.isArray(toolResult.chunks)) {
      retrievedChunks = toolResult.chunks.map((c: any) => ({
        id: c.id || 'kb-chunk',
        document_id: c.document_id || 'doc',
        document_title: c.documentTitle || c.document_title || 'Clinical Reference',
        source_name: c.sourceName || c.source_name || 'NHS/NICE Guidelines',
        source_url: c.sourceUrl || c.source_url || '#',
        language: activeLanguage,
        content: c.content || '',
        chunk_index: 0,
        metadata: {},
        similarity: c.similarity || 0.8,
        excerpt:
          (c.content || '').length > 180
            ? (c.content || '').substring(0, 177).trim() + '...'
            : c.content || '',
      }))
    }
  } catch (toolErr: any) {
    console.warn(`[TriageAgent] retrieve_guidelines tool call notice: ${toolErr.message}`)
  }

  // -------------------------------------------------------------------------
  // TOOL 2: get_profile_context (Invoked strictly through registry)
  // -------------------------------------------------------------------------
  let profileContextString: string | null = null
  if (input.userProfile && input.userProfile.personalise) {
    try {
      const profileToolResult = await registry.execute(
        'get_profile_context',
        { profile: input.userProfile },
        'triage',
        agentContext
      )
      toolCallsCount++
      if (profileToolResult?.profileContext) {
        profileContextString = profileToolResult.profileContext
      }
    } catch (profileErr: any) {
      console.warn(`[TriageAgent] get_profile_context tool call notice: ${profileErr.message}`)
    }
  }

  // -------------------------------------------------------------------------
  // ASSEMBLE PROMPT: Pacing & Maximum 2 Question Rounds Rule
  // -------------------------------------------------------------------------
  let systemPrompt = await loadTriagePrompt()

  // Explicit Language Instruction
  const languageLabel =
    activeLanguage === 'ta'
      ? 'Tamil (தமிழ்)'
      : activeLanguage === 'hi'
      ? 'Hindi (हिन्दी)'
      : 'English'
  systemPrompt += `\n\nLANGUAGE INSTRUCTION: Reply in ${languageLabel}. Provide all natural language text (message, headline, suggests, actions, warning_signs) in ${languageLabel}. Keep JSON field names strictly in English as specified in the schema.`

  // Check how many questions assistant previously asked
  const assistantQuestionsCount = messages.filter((m) => m.role === 'assistant').length
  if (assistantQuestionsCount >= 2) {
    systemPrompt += `\n\nCRITICAL CONVERSATION LIMIT: The patient has already completed ${assistantQuestionsCount} interactive question rounds. You MUST deliver final guidance now (output shape: "result"). Do NOT ask any more questions.`
  }

  // Attach Profile Context (Isolated in untrusted data block)
  if (profileContextString) {
    systemPrompt += `\n\n${wrapUntrustedContent(profileContextString, 'PROFILE_FIELDS')}`
  }

  // Attach Reference Material (Isolated in untrusted data block)
  if (retrievedChunks.length > 0) {
    const referenceMaterial = formatReferenceMaterial(retrievedChunks)
    systemPrompt += `\n\n${wrapUntrustedContent(referenceMaterial, 'KB_CHUNKS')}`
  }

  // Safety Retry or Extra Instructions
  if (input.extraInstruction) {
    systemPrompt += `\n\nIMPORTANT INSTRUCTION: ${input.extraInstruction}`
  }

  // -------------------------------------------------------------------------
  // MODEL CALL & EXACTLY ONE RETRY ON INVALID JSON
  // -------------------------------------------------------------------------
  let rawText = ''
  let parsedData: TriageResponse | null = null

  try {
    rawText = await modelRunner(messages, systemPrompt)
    let cleanJson = rawText
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim()

    let rawParsed: any = null
    try {
      rawParsed = JSON.parse(cleanJson)
    } catch {
      rawParsed = null
    }

    if (rawParsed) {
      const normalized = normalizeTriageOutput(rawParsed)
      // Enforce 2-round cap if model incorrectly tried to ask a 3rd round
      if (assistantQuestionsCount >= 2 && normalized.type === 'question') {
        normalized.type = 'result'
        normalized.urgency = 'see_doctor_soon'
        normalized.headline = 'Medical Evaluation Recommended'
        normalized.suggests = normalized.message || 'Based on your symptoms over multiple days, a medical evaluation is recommended.'
        normalized.actions = ['Schedule a consultation with a qualified doctor', 'Rest and monitor symptoms closely']
        normalized.warning_signs = ['Sudden worsening of symptoms', 'Difficulty breathing or chest tightness']
      }

      const val = triageResponseSchema.safeParse(normalized)
      if (val.success) {
        parsedData = val.data
      }
    }

    // Exactly one retry on invalid JSON
    if (!parsedData) {
      const retrySystemPrompt = `${systemPrompt}\n\nIMPORTANT: Your previous response was invalid JSON or failed the schema. Please output strictly valid JSON matching Shape 1 (question) or Shape 2 (result).`
      rawText = await modelRunner(messages, retrySystemPrompt)
      cleanJson = rawText
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim()

      try {
        rawParsed = JSON.parse(cleanJson)
      } catch {
        rawParsed = null
      }

      if (rawParsed) {
        const normalized = normalizeTriageOutput(rawParsed)
        if (assistantQuestionsCount >= 2 && normalized.type === 'question') {
          normalized.type = 'result'
          normalized.urgency = 'see_doctor_soon'
          normalized.headline = 'Medical Evaluation Recommended'
          normalized.suggests = normalized.message || 'Based on your symptoms, a medical evaluation is recommended.'
          normalized.actions = ['Schedule a consultation with a qualified doctor', 'Rest and monitor symptoms closely']
          normalized.warning_signs = ['Sudden worsening of symptoms', 'Difficulty breathing or chest tightness']
        }
        const val = triageResponseSchema.safeParse(normalized)
        if (val.success) {
          parsedData = val.data
        }
      }
    }
  } catch (err: any) {
    console.warn(`[TriageAgent] Model call error: ${err.message}`)
    throw err
  }

  // Fallback if model fails both attempts
  let isSchemaFailed = false
  if (!parsedData) {
    isSchemaFailed = true
    parsedData = {
      type: 'question',
      message: SAFE_FALLBACK_MESSAGE,
      quick_replies: ['Mild discomfort', 'Moderate pain', 'Started today', 'No other symptoms'],
      missing_information: [],
      confidence: 0.4,
    }
  }

  // -------------------------------------------------------------------------
  // BIND CITATIONS SERVER-SIDE (Never trust model text)
  // -------------------------------------------------------------------------
  if (retrievedChunks.length > 0) {
    const verifiedSources = buildVerifiedSources(retrievedChunks, rawText)
    if (verifiedSources.length > 0) {
      parsedData.sources = verifiedSources
    }
  }

  // -------------------------------------------------------------------------
  // EVALUATE CONFIDENCE (Low confidence flags, NEVER lowers urgency)
  // -------------------------------------------------------------------------
  const { isLowConfidence, flags } = checkTriageConfidence(parsedData)
  if (isSchemaFailed) {
    flags.push('schema_validation_failed')
  }

  return {
    result: parsedData,
    is_low_confidence: isLowConfidence,
    flags,
    rawModelText: rawText,
    retrievedChunks,
    toolCallsCount,
  }
}
