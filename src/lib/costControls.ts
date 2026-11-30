/**
 * SafeSteps Cost Controls & AI Quota Enforcement (Level 3 Hardened)
 *
 * Implements:
 * 1. 10-minute caching for identical RAG retrieval and embedding calls.
 * 2. Model tiering via environment variables (fast cheap model vs stronger reasoning model).
 * 3. Hard output token limits per agent.
 * 4. Daily per-user token budget tracked in PostgreSQL (exempt from emergency queries).
 * 5. Global kill switch (AI_ENABLED=false) triggering zero-LLM fail-safe guidance.
 */

// -----------------------------------------------------------------------------
// 1. 10-Minute Ephemeral Cache for Retrieval and Embeddings
// -----------------------------------------------------------------------------
const RETRIEVAL_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

interface CacheItem<T> {
  value: T;
  expiresAt: number;
}

const retrievalCache = new Map<string, CacheItem<any>>();
const embeddingCache = new Map<string, CacheItem<number[]>>();

export function getCachedRetrieval<T = any>(key: string): T | null {
  const item = retrievalCache.get(key);
  if (!item) return null;
  if (Date.now() > item.expiresAt) {
    retrievalCache.delete(key);
    return null;
  }
  return item.value as T;
}

export function setCachedRetrieval<T = any>(key: string, value: T): void {
  retrievalCache.set(key, {
    value,
    expiresAt: Date.now() + RETRIEVAL_CACHE_TTL_MS,
  });
}

export function getCachedEmbedding(text: string): number[] | null {
  const item = embeddingCache.get(text);
  if (!item) return null;
  if (Date.now() > item.expiresAt) {
    embeddingCache.delete(text);
    return null;
  }
  return item.value;
}

export function setCachedEmbedding(text: string, embedding: number[]): void {
  embeddingCache.set(text, {
    value: embedding,
    expiresAt: Date.now() + RETRIEVAL_CACHE_TTL_MS,
  });
}

export function clearCostControlCache(): void {
  retrievalCache.clear();
  embeddingCache.clear();
}

// -----------------------------------------------------------------------------
// 2. Model Tiering Configuration
// -----------------------------------------------------------------------------
export type AgentTask =
  | "router"
  | "query_rewrite"
  | "rerank"
  | "triage"
  | "medication"
  | "report"
  | "summary"
  | "trends";

export function getModelTier(task: AgentTask): string {
  // Fast, cost-efficient model for fast classification, rewriting, and reranking
  const fastModel = process.env.GEMINI_FAST_MODEL || process.env.GEMINI_MODEL || "gemini-2.0-flash";
  // Stronger clinical reasoning model for clinical triage, medications, and lab reports
  const reasoningModel = process.env.GEMINI_REASONING_MODEL || process.env.GEMINI_MODEL || "gemini-2.0-flash";

  switch (task) {
    case "router":
    case "query_rewrite":
    case "rerank":
      return fastModel;
    case "triage":
    case "medication":
    case "report":
    case "summary":
    case "trends":
    default:
      return reasoningModel;
  }
}

// -----------------------------------------------------------------------------
// 3. Hard Token Caps per Agent
// -----------------------------------------------------------------------------
export const AGENT_OUTPUT_TOKEN_CAPS: Record<AgentTask, number> = {
  router: 150,
  query_rewrite: 100,
  rerank: 250,
  triage: 800,
  medication: 800,
  report: 1000,
  summary: 800,
  trends: 800,
};

export function getAgentOutputTokenCap(task: AgentTask): number {
  return AGENT_OUTPUT_TOKEN_CAPS[task] || 800;
}

// -----------------------------------------------------------------------------
// 4. Daily Per-User Token Budget (Database + Fail-Open Fallback)
// -----------------------------------------------------------------------------
export const DAILY_TOKEN_BUDGET_MESSAGE =
  "You've reached today's limit for health consultations. If you have new or worsening symptoms, or need urgent clinical advice, please contact NHS 111, your GP practice, or emergency services (112/999).";

export interface TokenBudgetResult {
  allowed: boolean;
  currentUsage: number;
  dailyLimit: number;
}

// In-memory fallback for test environments or DB outages
const localDailyUsage = new Map<string, { date: string; tokens: number }>();

export async function checkUserDailyTokenBudget(
  userId: string,
  tokensToAdd = 0,
  supabaseClient?: any
): Promise<TokenBudgetResult> {
  const dailyLimit = Number(process.env.DAILY_USER_TOKEN_LIMIT) || 50000;
  const todayStr = new Date().toISOString().slice(0, 10);

  if (supabaseClient) {
    try {
      const { data, error } = await supabaseClient.rpc("check_and_record_token_usage", {
        p_user_id: userId,
        p_tokens_to_add: tokensToAdd,
        p_daily_limit: dailyLimit,
      });

      if (!error && data) {
        return {
          allowed: Boolean(data.allowed),
          currentUsage: Number(data.current_usage) || 0,
          dailyLimit: Number(data.daily_limit) || dailyLimit,
        };
      }
    } catch {
      // Fall through to local fallback
    }
  }

  // Local fallback
  let record = localDailyUsage.get(userId);
  if (!record || record.date !== todayStr) {
    record = { date: todayStr, tokens: 0 };
    localDailyUsage.set(userId, record);
  }

  if (record.tokens >= dailyLimit) {
    return {
      allowed: false,
      currentUsage: record.tokens,
      dailyLimit,
    };
  }

  if (tokensToAdd > 0) {
    record.tokens += tokensToAdd;
  }

  return {
    allowed: true,
    currentUsage: record.tokens,
    dailyLimit,
  };
}

export function resetLocalTokenBudgetStore(): void {
  localDailyUsage.clear();
}

// -----------------------------------------------------------------------------
// 5. Global Kill Switch (AI_ENABLED)
// -----------------------------------------------------------------------------
export function isAiEnabled(): boolean {
  return process.env.AI_ENABLED !== "false";
}

export const KILL_SWITCH_FALLBACK_MESSAGE = {
  urgency: "see_doctor_soon" as const,
  guidance:
    "SafeSteps automated AI assistance is temporarily undergoing scheduled maintenance. If you are experiencing serious or life-threatening symptoms, please call emergency services immediately (112 or 108). For non-emergency health concerns, please consult a healthcare professional.",
  redFlags: [
    "Severe difficulty breathing or chest tightness",
    "Sudden weakness, facial drooping, or speech difficulty",
    "Heavy bleeding or loss of consciousness",
  ],
  nextSteps: [
    "For emergency medical assistance in India, call 112 or 108.",
    "For mental health support, contact Tele-MANAS at 14416.",
    "For non-emergency health questions, visit your local clinic or primary care physician.",
  ],
  sources: [],
};
