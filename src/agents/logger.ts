import { AgentName } from './types'

export type AgentRunOutcome =
  | 'success'
  | 'fallback'
  | 'emergency_intercept'
  | 'guardrail_blocked'
  | 'error'

/**
 * Strict telemetry entry specification.
 *
 * PRIVACY GUARANTEE (Caldicott Principles 1 & 2):
 * This interface and the logger function strictly disallow any clinical text,
 * user queries, prompt templates, or AI output strings.
 */
export interface AgentRunLogEntry {
  userId?: string | null
  conversationId?: string | null
  agent: AgentName
  durationMs: number
  toolCallsCount: number
  outcome: AgentRunOutcome
  confidence?: number | null
  errorCategory?: string | null
  inputTokens?: number | null
  outputTokens?: number | null
  retrievalMs?: number | null
  modelName?: string | null
}

// Prohibited fields list to block accidental data leakage
const PROHIBITED_KEYS = new Set([
  'content',
  'message',
  'messages',
  'prompt',
  'output',
  'input',
  'query',
  'rawModelText',
  'history',
  'profile',
  'allergies',
  'conditions',
])

/**
 * Sanitizes and extracts strictly non-sensitive telemetry fields.
 * Any prohibited or unrecognized keys are stripped.
 */
export function sanitizeTelemetry(raw: Record<string, any>): AgentRunLogEntry {
  for (const key of Object.keys(raw)) {
    if (PROHIBITED_KEYS.has(key)) {
      console.warn(
        `[Telemetry Guard] Privacy violation prevented: Prohibited field "${key}" was passed to logger and dropped.`
      )
    }
  }

  const confidence =
    typeof raw.confidence === 'number' && !isNaN(raw.confidence)
      ? Math.max(0, Math.min(1, Number(raw.confidence.toFixed(3))))
      : null

  return {
    userId: typeof raw.userId === 'string' ? raw.userId : null,
    conversationId: typeof raw.conversationId === 'string' ? raw.conversationId : null,
    agent: raw.agent as AgentName,
    durationMs: Math.max(0, Math.round(Number(raw.durationMs) || 0)),
    toolCallsCount: Math.max(0, Math.round(Number(raw.toolCallsCount) || 0)),
    outcome: raw.outcome as AgentRunOutcome,
    confidence,
    errorCategory: typeof raw.errorCategory === 'string' ? raw.errorCategory.slice(0, 100) : null,
    inputTokens: typeof raw.inputTokens === 'number' && !isNaN(raw.inputTokens) ? Math.max(0, Math.round(raw.inputTokens)) : null,
    outputTokens: typeof raw.outputTokens === 'number' && !isNaN(raw.outputTokens) ? Math.max(0, Math.round(raw.outputTokens)) : null,
    retrievalMs: typeof raw.retrievalMs === 'number' && !isNaN(raw.retrievalMs) ? Math.max(0, Math.round(raw.retrievalMs)) : null,
    modelName: typeof raw.modelName === 'string' ? raw.modelName.slice(0, 60) : null,
  }
}

/**
 * Persists an agent run telemetry event.
 * Non-blocking: Errors are caught and logged as warnings so clinical guidance is never interrupted.
 */
export async function logAgentRun(
  entry: AgentRunLogEntry,
  supabaseClient?: any
): Promise<void> {
  const telemetry = sanitizeTelemetry(entry as any)

  if (!supabaseClient) {
    // In local dev without DB or test environments, record to telemetry console
    return
  }

  try {
    await supabaseClient.from('agent_runs').insert({
      user_id: telemetry.userId,
      conversation_id: telemetry.conversationId,
      agent: telemetry.agent,
      duration_ms: telemetry.durationMs,
      tool_calls_count: telemetry.toolCallsCount,
      outcome: telemetry.outcome,
      confidence: telemetry.confidence,
      error_category: telemetry.errorCategory,
      input_tokens: telemetry.inputTokens,
      output_tokens: telemetry.outputTokens,
      retrieval_ms: telemetry.retrievalMs,
      model_name: telemetry.modelName,
    })
  } catch (err: any) {
    const code = err?.code || err?.name || 'TelemetryError'
    console.warn(`[SafeSteps Telemetry Warning] Failed to log agent run: ${code}`)
  }
}
