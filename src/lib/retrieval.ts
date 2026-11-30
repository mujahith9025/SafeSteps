/**
 * SafeSteps RAG Clinical Knowledge Base Retrieval Service
 *
 * Implements Hybrid Search (Full-Text Search + Vector Cosine Distance)
 * with Reciprocal Rank Fusion (RRF) and optional LLM-based Re-ranking.
 *
 * Safety Inviolability:
 * - Retrieval is advisory only and NEVER relaxes Level 1 safety rules (no diagnoses, no doses, no prescriptions).
 * - Safety checks (emergency check, guardrail) NEVER depend on retrieval.
 * - If retrieval encounters any network, embedding, or database error, SafeSteps continues smoothly without retrieval.
 * - Data Minimization: Query rewriting logs only the fact that rewriting occurred, never user text.
 */

import { getGeminiClient, getGeminiEmbeddingModel, getGeminiModel } from "./gemini";
import { createClient } from "./supabase/server";
import { SourceCitation } from "@/types/response";
import { wrapUntrustedContent } from "@/safety/wrapUntrusted";
import { getCachedRetrieval, setCachedRetrieval } from "./costControls";

/**
 * Tunable similarity and fusion thresholds.
 */
export const MIN_SIMILARITY_THRESHOLD = 0.5;
export const MIN_FUSED_SCORE_THRESHOLD = 0.005;
export const DEFAULT_MATCH_COUNT = 5;
export const DEFAULT_CANDIDATE_COUNT = 20;
export const EXPECTED_EMBEDDING_DIM = 768;

export type RerankMode = "none" | "llm";

export interface RetrievedChunk {
  id: string;
  document_id: string;
  document_title: string;
  source_name: string;
  source_url: string;
  language: string;
  content: string;
  chunk_index: number;
  metadata: {
    heading?: string;
    char_count?: number;
    [key: string]: unknown;
  };
  similarity: number;
  excerpt: string;
  // Hybrid search & re-ranking fields
  keyword_score?: number;
  vector_score?: number;
  fused_score?: number;
  llm_relevance_score?: number;
  is_fallback?: boolean;
  language_label?: string;
}

// ---------------------------------------------------------------------------
// 1. IN-MEMORY EMBEDDING CACHE (10-MINUTE TTL)
// ---------------------------------------------------------------------------

interface EmbeddingCacheEntry {
  embedding: number[];
  expiresAt: number;
}

const embeddingCache = new Map<string, EmbeddingCacheEntry>();
export const EMBEDDING_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

export function getCachedQueryEmbedding(query: string): number[] | null {
  const key = query.trim().toLowerCase();
  const entry = embeddingCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    embeddingCache.delete(key);
    return null;
  }
  return entry.embedding;
}

export function setCachedQueryEmbedding(
  query: string,
  embedding: number[],
  ttlMs = EMBEDDING_CACHE_TTL_MS
): void {
  const key = query.trim().toLowerCase();
  embeddingCache.set(key, {
    embedding,
    expiresAt: Date.now() + ttlMs,
  });
}

export function clearEmbeddingCache(): void {
  embeddingCache.clear();
}

// ---------------------------------------------------------------------------
// 2. RECIPROCAL RANK FUSION (RRF) PURE COMPUTATION
// ---------------------------------------------------------------------------

export interface RrfCandidate<T = unknown> {
  id: string;
  item: T;
  score?: number;
}

export interface FusedResult<T = unknown> {
  id: string;
  item: T;
  keywordScore: number;
  vectorScore: number;
  keywordRank?: number;
  vectorRank?: number;
  fusedScore: number;
}

/**
 * Computes Reciprocal Rank Fusion across keyword and vector candidate rankings.
 * RRF score formula: Sum(weight_m / (k + rank_m))
 *
 * @param vectorList Ranked items from vector similarity search (1-based index)
 * @param keywordList Ranked items from full-text keyword search (1-based index)
 * @param options k constant (default: 60), weights
 */
export function computeReciprocalRankFusion<T>(
  vectorList: Array<RrfCandidate<T>>,
  keywordList: Array<RrfCandidate<T>>,
  options?: {
    k?: number;
    vectorWeight?: number;
    keywordWeight?: number;
  }
): Array<FusedResult<T>> {
  const k = options?.k ?? 60;
  const vWeight = options?.vectorWeight ?? 1.0;
  const kWeight = options?.keywordWeight ?? 1.0;

  const fusedMap = new Map<
    string,
    {
      item: T;
      vectorScore: number;
      keywordScore: number;
      vectorRank?: number;
      keywordRank?: number;
      fusedScore: number;
    }
  >();

  // 1. Process vector rankings
  vectorList.forEach((entry, idx) => {
    const rank = idx + 1;
    const vScore = entry.score ?? 0;
    const rrfContrib = vWeight / (k + rank);

    fusedMap.set(entry.id, {
      item: entry.item,
      vectorScore: vScore,
      keywordScore: 0,
      vectorRank: rank,
      fusedScore: rrfContrib,
    });
  });

  // 2. Process keyword rankings
  keywordList.forEach((entry, idx) => {
    const rank = idx + 1;
    const kwScore = entry.score ?? 0;
    const rrfContrib = kWeight / (k + rank);

    const existing = fusedMap.get(entry.id);
    if (existing) {
      existing.keywordScore = kwScore;
      existing.keywordRank = rank;
      existing.fusedScore += rrfContrib;
    } else {
      fusedMap.set(entry.id, {
        item: entry.item,
        vectorScore: 0,
        keywordScore: kwScore,
        keywordRank: rank,
        fusedScore: rrfContrib,
      });
    }
  });

  // 3. Sort descending by fusedScore (with vectorScore as tie-breaker)
  const results: Array<FusedResult<T>> = Array.from(fusedMap.entries()).map(
    ([id, val]) => ({
      id,
      item: val.item,
      keywordScore: val.keywordScore,
      vectorScore: val.vectorScore,
      keywordRank: val.keywordRank,
      vectorRank: val.vectorRank,
      fusedScore: val.fusedScore,
    })
  );

  results.sort((a, b) => {
    if (Math.abs(b.fusedScore - a.fusedScore) > 0.000001) {
      return b.fusedScore - a.fusedScore;
    }
    return b.vectorScore - a.vectorScore;
  });

  return results;
}

// ---------------------------------------------------------------------------
// 3. RE-RANKING STRATEGIES (RERANK_MODE)
// ---------------------------------------------------------------------------

export function getRerankMode(override?: RerankMode): RerankMode {
  if (override) return override;
  const envVal = (process.env.RERANK_MODE || "").toLowerCase().trim();
  if (envVal === "llm") return "llm";
  return "none";
}

/**
 * Re-ranks candidates using a lightweight Gemini model call.
 * Prompts the model to score each passage from 0 to 10 for clinical relevance.
 */
export async function rerankCandidatesWithLLM(
  query: string,
  candidates: RetrievedChunk[],
  topK = DEFAULT_MATCH_COUNT
): Promise<RetrievedChunk[]> {
  if (!candidates || candidates.length <= 1) {
    return candidates;
  }

  try {
    const client = getGeminiClient();
    const model = getGeminiModel();

    const candidateBriefs = candidates.map((c, i) => ({
      index: i + 1,
      title: c.document_title,
      heading: c.metadata?.heading || "",
      text: c.content.slice(0, 350),
    }));

    const prompt = `You are a clinical retrieval evaluator.
User Health Query: "${query}"

Rate the relevance of each candidate medical reference passage to providing clinical guidance for the user's inquiry.
Assign each passage a relevance score between 0.0 and 10.0:
- 10.0: Directly addresses the exact symptoms/condition and provides clear protocol guidance.
- 5.0: Related topic or general background information.
- 0.0: Completely irrelevant or off-topic.

Candidate Passages:
${JSON.stringify(candidateBriefs, null, 2)}

Return strictly valid JSON array of objects with fields "index" (number) and "score" (number between 0.0 and 10.0). Do not include any other markdown or text.
Example: [{"index": 1, "score": 9.5}, {"index": 2, "score": 3.0}]`;

    const response = await client.models.generateContent({
      model,
      contents: prompt,
      config: {
        temperature: 0.0,
        responseMimeType: "application/json",
      },
    });

    const raw = (response.text || "").trim();
    const cleanJson = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    const parsed = JSON.parse(cleanJson);
    if (Array.isArray(parsed)) {
      const scoreMap = new Map<number, number>();
      for (const item of parsed) {
        if (typeof item.index === "number" && typeof item.score === "number") {
          scoreMap.set(item.index, item.score);
        }
      }

      const scored = candidates.map((c, i) => {
        const score = scoreMap.get(i + 1) ?? 5.0;
        return {
          ...c,
          llm_relevance_score: score,
        };
      });

      scored.sort((a, b) => (b.llm_relevance_score ?? 0) - (a.llm_relevance_score ?? 0));
      return scored.slice(0, topK);
    }
  } catch (err: any) {
    console.warn(`[SafeSteps Retrieval] LLM re-ranking notice (${err.message}); preserving fused rank.`);
  }

  return candidates.slice(0, topK);
}

// ---------------------------------------------------------------------------
// 4. QUERY REWRITING (CONVERSATIONAL CONTEXTUALIZATION)
// ---------------------------------------------------------------------------

/**
 * Detects if a user message is a dependent follow-up question requiring conversational resolution.
 */
export function isFollowUpQuery(query: string): boolean {
  const q = query.trim().toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;
  if (words.length <= 2) return true;

  const followUpRegex =
    /\b(?:what about|how about|what if|and for|can i|can they|is it|is that|same for|does that|what should|what else|child|baby|kid|toddler|elderly|pregnant|worse|longer|again|paracetamol|ibuprofen|antibiotic|dosage|take)\b/i;

  return words.length < 12 && followUpRegex.test(q);
}

/**
 * Builds a standalone search query from conversational context for follow-up turns.
 * Logs ONLY that rewriting occurred (Caldicott Data Minimization).
 */
export async function rewriteQueryForRetrieval(
  latestMessage: string,
  earlierMessages?: Array<{ role: string; content: string }>,
  options?: {
    fastModelCall?: (prompt: string) => Promise<string>;
    disableLLMRewrite?: boolean;
  }
): Promise<{ query: string; wasRewritten: boolean }> {
  const cleanLatest = (latestMessage || "").trim();
  if (!earlierMessages || earlierMessages.length === 0) {
    return { query: cleanLatest, wasRewritten: false };
  }

  if (!isFollowUpQuery(cleanLatest)) {
    return { query: cleanLatest, wasRewritten: false };
  }

  const priorUserTexts = earlierMessages
    .filter((m) => m.role === "user" && m.content.trim() !== cleanLatest)
    .slice(-2)
    .map((m) => m.content.trim().replace(/\s+/g, " "))
    .filter((t) => t.length > 0);

  if (priorUserTexts.length === 0) {
    return { query: cleanLatest, wasRewritten: false };
  }

  const priorSummary = priorUserTexts.join("; ");
  let standaloneQuery = `${cleanLatest} (${priorSummary})`;

  if (!options?.disableLLMRewrite) {
    try {
      const runner =
        options?.fastModelCall ||
        (async (p: string) => {
          const client = getGeminiClient();
          const model = getGeminiModel();
          const res = await client.models.generateContent({
            model,
            contents: p,
            config: {
              temperature: 0.0,
              maxOutputTokens: 60,
            },
          });
          return res.text || "";
        });

      const rewritePrompt = `Context: Patient reported prior symptoms: "${priorSummary}".
Follow-up Question: "${cleanLatest}".
Task: Rewrite the follow-up question into a concise standalone clinical search query for retrieving medical guidance. Include the relevant symptom and patient category if mentioned (e.g. child, adult). Output only the search query string, nothing else.`;

      const rewritten = (await runner(rewritePrompt))
        .trim()
        .replace(/^["']|["']$/g, "")
        .replace(/\n+/g, " ");

      if (rewritten.length > 0 && rewritten.length < 250) {
        standaloneQuery = rewritten;
      }
    } catch {
      // Graceful fallback to rule-based combination
    }
  }

  // Caldicott Data Minimization: Log ONLY that query rewriting happened
  console.log("[SafeSteps Retrieval] Query rewriting applied: true");

  return { query: standaloneQuery, wasRewritten: true };
}

/**
 * Builds a search query from the latest user message plus prior conversation history.
 */
export function buildRetrievalQuery(
  latestMessage: string,
  earlierMessages?: Array<{ role: string; content: string }>
): string {
  const cleanLatest = (latestMessage || "").trim();
  if (!earlierMessages || earlierMessages.length === 0) {
    return cleanLatest;
  }

  const priorUserTexts = earlierMessages
    .filter((m) => m.role === "user" && m.content.trim() !== cleanLatest)
    .slice(-2)
    .map((m) => m.content.trim().replace(/\s+/g, " "))
    .filter((t) => t.length > 0);

  if (priorUserTexts.length === 0) {
    return cleanLatest;
  }

  const priorSummary = priorUserTexts.join("; ");
  const combined = `${cleanLatest} (Prior symptoms: ${priorSummary})`;

  if (combined.length > 500) {
    return combined.substring(0, 497) + "...";
  }

  return combined;
}

// ---------------------------------------------------------------------------
// 5. QUERY EMBEDDING GENERATION WITH 10-MINUTE CACHING
// ---------------------------------------------------------------------------

export async function generateQueryEmbedding(query: string): Promise<number[]> {
  const cached = getCachedQueryEmbedding(query);
  if (cached) {
    return cached;
  }

  const client = getGeminiClient();
  const model = getGeminiEmbeddingModel();

  const response = await client.models.embedContent({
    model,
    contents: query,
    config: {
      outputDimensionality: EXPECTED_EMBEDDING_DIM,
    },
  });

  const values =
    (response as any).embeddings?.[0]?.values ||
    (response as any).embedding?.values;

  if (!values || !Array.isArray(values)) {
    throw new Error("Gemini returned an empty query embedding.");
  }

  if (values.length !== EXPECTED_EMBEDDING_DIM) {
    throw new Error(
      `Embedding dimension mismatch: got ${values.length}, expected ${EXPECTED_EMBEDDING_DIM}.`
    );
  }

  setCachedQueryEmbedding(query, values);
  return values;
}

// ---------------------------------------------------------------------------
// 6. MAIN HYBRID RETRIEVAL SERVICE
// ---------------------------------------------------------------------------

export interface RetrieveContextOptions {
  minSimilarity?: number;
  minFusedScore?: number;
  matchCount?: number;
  candidateCount?: number;
  rerankMode?: RerankMode;
  keywordWeight?: number;
  vectorWeight?: number;
  supabaseClient?: any;
}

/**
 * Retrieves top matching clinical knowledge chunks using Hybrid Search (FTS + Vector Cosine)
 * with Reciprocal Rank Fusion (RRF), language fallback, and configurable re-ranking.
 *
 * @param query Latest user query or contextual query
 * @param language User language filter ('en', 'ta', 'hi')
 * @param options Tunables for threshold, counts, reranking mode, and Supabase client
 * @returns Array of retrieved chunks above minimum threshold, or [] if no relevant material
 */
export async function retrieveContext(
  query: string,
  language?: string,
  options?: RetrieveContextOptions
): Promise<RetrievedChunk[]> {
  if (!query || query.trim().length === 0) {
    return [];
  }

  const minSimilarity = options?.minSimilarity ?? MIN_SIMILARITY_THRESHOLD;
  const minFusedScore = options?.minFusedScore ?? MIN_FUSED_SCORE_THRESHOLD;
  const matchCount = options?.matchCount ?? DEFAULT_MATCH_COUNT;
  const candidateCount = options?.candidateCount ?? DEFAULT_CANDIDATE_COUNT;
  const rerankMode = getRerankMode(options?.rerankMode);
  const keywordWeight = options?.keywordWeight ?? 1.0;
  const vectorWeight = options?.vectorWeight ?? 1.0;

  // 10-Minute Ephemeral Retrieval Cache Check
  const retrievalCacheKey = `${query.trim().toLowerCase()}:${language || "en"}:${matchCount}:${rerankMode}:${keywordWeight}:${vectorWeight}`;
  const cachedResult = getCachedRetrieval<RetrievedChunk[]>(retrievalCacheKey);
  if (cachedResult) {
    return cachedResult;
  }

  // 1. Generate Query Embedding (cached for 10 minutes)
  const queryEmbedding = await generateQueryEmbedding(query);

  // 2. Resolve Supabase Client
  const supabase = options?.supabaseClient || (await createClient());
  const activeLanguage = language && language !== "all" ? language : null;

  // 3. Helper to query hybrid_search RPC (with graceful fallback to match_kb_chunks if migration pending)
  async function executeHybridRpc(langFilter: string | null) {
    const { data, error } = await supabase.rpc("hybrid_search", {
      query_text: query,
      query_embedding: queryEmbedding,
      match_count: candidateCount,
      language_filter: langFilter,
      keyword_weight: keywordWeight,
      vector_weight: vectorWeight,
    });

    if (!error && Array.isArray(data)) {
      return { data, method: "hybrid" as const };
    }

    // Graceful fallback to match_kb_chunks if hybrid_search RPC not yet registered
    const fallbackRes = await supabase.rpc("match_kb_chunks", {
      query_embedding: queryEmbedding,
      match_count: candidateCount,
      language_filter: langFilter,
    });

    if (fallbackRes.error) {
      throw new Error(`Knowledge base RPC failed: ${fallbackRes.error.message}`);
    }

    return { data: fallbackRes.data || [], method: "vector_only" as const };
  }

  // 4. Primary search attempt with user language filter
  let isLanguageFallback = false;
  let { data: rawCandidates, method } = await executeHybridRpc(activeLanguage);

  // 5. Language Fallback: If no chunks found for non-English query, fall back to English sources
  if (
    (!rawCandidates || rawCandidates.length === 0) &&
    activeLanguage &&
    activeLanguage !== "en"
  ) {
    const fallbackSearch = await executeHybridRpc("en");
    if (fallbackSearch.data && fallbackSearch.data.length > 0) {
      rawCandidates = fallbackSearch.data;
      method = fallbackSearch.method;
      isLanguageFallback = true;
    }
  }

  if (!rawCandidates || !Array.isArray(rawCandidates) || rawCandidates.length === 0) {
    return [];
  }

  // 6. Map and normalize candidate chunks
  const candidateChunks: RetrievedChunk[] = rawCandidates
    .map((row: any) => {
      const fullText = (row.content || "").trim();
      const excerpt =
        fullText.length > 180 ? fullText.substring(0, 177).trim() + "..." : fullText;

      const vectorScore =
        typeof row.vector_score === "number"
          ? row.vector_score
          : typeof row.similarity === "number"
          ? row.similarity
          : 0;

      const keywordScore = typeof row.keyword_score === "number" ? row.keyword_score : 0;
      const fusedScore =
        typeof row.fused_score === "number" ? row.fused_score : vectorScore;

      return {
        id: String(row.id),
        document_id: String(row.document_id),
        document_title: String(row.document_title || "Clinical Reference Document"),
        source_name: String(row.source_name || "SafeSteps Public Health Knowledge"),
        source_url: String(row.source_url || "#"),
        language: String(row.language || "en"),
        content: fullText,
        chunk_index: Number(row.chunk_index || 0),
        metadata: (row.metadata || {}) as Record<string, unknown>,
        similarity: vectorScore,
        keyword_score: keywordScore,
        vector_score: vectorScore,
        fused_score: fusedScore,
        excerpt,
        is_fallback: isLanguageFallback,
        language_label: isLanguageFallback
          ? "English reference (translated guidance)"
          : undefined,
      };
    })
    .filter((chunk: RetrievedChunk) => {
      // Threshold validation: requires either sufficient vector similarity or fused score
      if (method === "hybrid") {
        return (
          (chunk.fused_score !== undefined && chunk.fused_score >= minFusedScore) ||
          chunk.similarity >= minSimilarity
        );
      }
      return chunk.similarity >= minSimilarity;
    });

  if (candidateChunks.length === 0) {
    // Explicit "no relevant material" result
    return [];
  }

  // 7. Re-ranking: "llm" (Gemini relevance scoring) or "none" (RRF fused score top-K)
  let finalChunks = candidateChunks;
  if (rerankMode === "llm") {
    finalChunks = await rerankCandidatesWithLLM(query, candidateChunks, matchCount);
  } else {
    finalChunks = candidateChunks.slice(0, matchCount);
  }

  setCachedRetrieval(retrievalCacheKey, finalChunks);
  return finalChunks;
}

// ---------------------------------------------------------------------------
// 7. FORMATTING & SOURCE CITATION BUILDERS
// ---------------------------------------------------------------------------

/**
 * Formats retrieved chunks into the prompt section.
 * Includes explicit language notices if English fallback guidance is utilized.
 */
export function formatReferenceMaterial(chunks: RetrievedChunk[]): string {
  if (!chunks || chunks.length === 0) {
    return "";
  }

  const sections = chunks.map((chunk, index) => {
    const heading = chunk.metadata?.heading ? ` > ${chunk.metadata.heading}` : "";
    const langNotice = chunk.is_fallback
      ? ` [Note: English reference guidance used; no direct localized translation available]`
      : "";
    const scoreNotice =
      chunk.llm_relevance_score !== undefined
        ? `Relevance: ${chunk.llm_relevance_score.toFixed(1)}/10`
        : `Similarity: ${(chunk.similarity * 100).toFixed(0)}%`;

    return `[${index + 1}] Title: ${chunk.document_title}${heading}${langNotice}
Source: ${chunk.source_name} (${chunk.source_url})
${scoreNotice}
Excerpt:
${chunk.content}`;
  });

  const rawBlock =
    `--- REFERENCE MATERIAL (use as the basis for general information; cite by number) ---\n` +
    `The following excerpts are trusted public health guidance retrieved for this query. ` +
    `Base general information on this material when relevant, and cite by number (e.g. [1] or [Ref 1]). ` +
    `NEVER invent or hallucinate sources.\n\n` +
    sections.join("\n\n") +
    `\n----------------------------------------------------------------------------------------`;

  return `\n\n${wrapUntrustedContent(rawBlock, "KB_CHUNKS")}`;
}

/**
 * Builds verified source citations strictly from the retrieved chunks.
 * Ensures the model can NEVER invent an unauthorized citation or source URL.
 */
export function buildVerifiedSources(
  retrievedChunks: RetrievedChunk[],
  modelText?: string
): SourceCitation[] {
  if (!retrievedChunks || retrievedChunks.length === 0) {
    return [];
  }

  const citedIndices = new Set<number>();
  if (modelText) {
    const matches = modelText.matchAll(
      /\[(?:Ref|Source|ref\.?)?\s*(\d+)\]|(?:Ref|Reference)\s+(\d+)/gi
    );
    for (const match of matches) {
      const num = parseInt(match[1] || match[2], 10);
      if (!isNaN(num) && num >= 1 && num <= retrievedChunks.length) {
        citedIndices.add(num - 1);
      }
    }
  }

  const candidateChunks =
    citedIndices.size > 0
      ? Array.from(citedIndices)
          .sort((a, b) => a - b)
          .map((idx) => retrievedChunks[idx])
          .filter(Boolean)
      : retrievedChunks.slice(0, 3);

  const seenUrls = new Set<string>();
  const citations: SourceCitation[] = [];

  candidateChunks.forEach((chunk, idx) => {
    if (chunk && !seenUrls.has(chunk.source_url)) {
      seenUrls.add(chunk.source_url);
      const titleWithLang = chunk.is_fallback
        ? `${chunk.document_title} (English Reference)`
        : chunk.document_title;

      citations.push({
        id: String(idx + 1),
        title: titleWithLang,
        source_name: chunk.source_name,
        source_url: chunk.source_url,
        excerpt: chunk.excerpt,
        similarity: chunk.similarity,
      });
    }
  });

  return citations;
}
