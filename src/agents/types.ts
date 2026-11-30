import { z } from 'zod'

/**
 * Valid Agent Names across the SafeSteps Multi-Agent Clinical Architecture
 */
export type AgentName =
  | 'router'
  | 'triage'
  | 'report'
  | 'medication'
  | 'summary'
  | 'trends'

/**
 * Shared Context supplied to every Agent and Tool execution.
 * Ensures consistent handling of user identity, language, history, and medical context.
 */
export interface AgentContext {
  userId: string | null
  language: 'en' | 'ta' | 'hi'
  profileContext?: string | null
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>
  retrievedSources?: Array<{
    title: string
    source: string
    url?: string | null
    licence?: string | null
  }>
  attachments?: Array<{
    type: string
    url?: string
    content?: string
  }>
  conversationId?: string | null
  userProfile?: any
  supabaseClient?: any
  clientIp?: string
}

/**
 * Standardized, validated output produced by an Agent run.
 * Guarantees type safety, confidence scoring, audit duration, and guideline citations.
 */
export interface AgentResult<T = any> {
  agent: AgentName
  output: T
  sources: Array<{
    title: string
    source: string
    url?: string | null
    licence?: string | null
  }>
  confidence: number // Value between 0.0 and 1.0
  durationMs: number
  toolCallsCount: number
  rawModelText?: string
}

/**
 * Tool Definition Specification.
 * Every tool defines strict Zod input/output validation, per-tool timeouts, and an agent allowlist.
 */
export interface Tool<TInput = any, TOutput = any> {
  name: string
  description: string
  inputSchema: z.ZodType<TInput>
  outputSchema?: z.ZodType<TOutput>
  run: (input: TInput, context: AgentContext) => Promise<TOutput>
  timeoutMs?: number
  allowedAgents: AgentName[]
}

/**
 * Valid Router Intents categorized across clinical specialities and safety boundaries.
 */
export const routerIntentSchema = z.enum([
  'symptom_triage',
  'report_explanation',
  'medication_question',
  'trends_question',
  'visit_summary',
  'general_health_info',
  'off_topic',
  'unsafe_request',
])

export type RouterIntent = z.infer<typeof routerIntentSchema>

/**
 * Validated output structure for the Router Agent.
 */
export const routerOutputSchema = z.object({
  intent: routerIntentSchema,
  confidence: z.number().min(0).max(1),
  needs_clarification: z.boolean(),
  clarifying_question: z.string().nullable().optional(),
  reasoning: z.string().optional(),
  isShortcut: z.boolean().optional(),
})

export type RouterOutput = z.infer<typeof routerOutputSchema>

/**
 * Context input supplied to the Router Agent.
 */
export interface RouterInput {
  latestMessage: string
  recentSummary?: string
  attachmentType?: 'none' | 'image' | 'pdf'
  sourcePage?: 'chat' | 'reports' | 'medicines' | 'trends' | 'summary' | string
  conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>
}

