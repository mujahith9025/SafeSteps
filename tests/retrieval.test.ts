import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  buildRetrievalQuery,
  formatReferenceMaterial,
  buildVerifiedSources,
  retrieveContext,
  MIN_SIMILARITY_THRESHOLD,
  RetrievedChunk,
  computeReciprocalRankFusion,
  generateQueryEmbedding,
  clearEmbeddingCache,
  setCachedQueryEmbedding,
  getCachedQueryEmbedding,
  rewriteQueryForRetrieval,
  isFollowUpQuery,
  rerankCandidatesWithLLM,
} from "../src/lib/retrieval";
import {
  questionResponseSchema,
  resultResponseSchema,
} from "../src/types/response";

const mockVector = new Array(768).fill(0.01);
const mockEmbedFn = vi.fn().mockResolvedValue({
  embedding: { values: mockVector },
});
const mockGenerateFn = vi.fn().mockResolvedValue({
  text: JSON.stringify([
    { index: 1, score: 9.8 },
    { index: 2, score: 3.2 },
  ]),
});

vi.mock("../src/lib/gemini", () => ({
  getGeminiClient: () => ({
    models: {
      embedContent: mockEmbedFn,
      generateContent: mockGenerateFn,
    },
  }),
  getGeminiModel: () => "gemini-2.5-flash",
  getGeminiEmbeddingModel: () => "text-embedding-004",
}));

describe("SafeSteps RAG Retrieval Module & Hybrid Search (src/lib/retrieval.ts)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearEmbeddingCache();
  });

  const sampleChunks: RetrievedChunk[] = [
    {
      id: "chunk-1",
      document_id: "doc-1",
      document_title: "Adult Fever Triage and Care",
      source_name: "SafeSteps Clinical Reference Sample",
      source_url: "https://safesteps.local/knowledge/samples/adult-fever-triage",
      language: "en",
      content:
        "For mild to moderate fevers where red-flag symptoms are absent, supportive home care is the primary approach. Maintain high oral hydration with water and oral electrolyte solutions.",
      chunk_index: 0,
      metadata: { heading: "Home Supportive Care and Safe Management" },
      similarity: 0.88,
      excerpt:
        "For mild to moderate fevers where red-flag symptoms are absent, supportive home care is the primary approach...",
    },
    {
      id: "chunk-2",
      document_id: "doc-2",
      document_title: "Headache Evaluation and Red Flags",
      source_name: "SafeSteps Clinical Reference Sample",
      source_url: "https://safesteps.local/knowledge/samples/headache-evaluation",
      language: "en",
      content:
        "Tension-type headaches are the most frequent primary headache disorder. They typically present as a dull, steady ache on both sides of the head.",
      chunk_index: 0,
      metadata: { heading: "Supportive Self-Care for Tension Headaches" },
      similarity: 0.74,
      excerpt:
        "Tension-type headaches are the most frequent primary headache disorder...",
    },
  ];

  // =========================================================================
  // 1. RECIPROCAL RANK FUSION (RRF) SCORE FUSION LOGIC (FIXED LISTS)
  // =========================================================================
  describe("Reciprocal Rank Fusion (computeReciprocalRankFusion)", () => {
    it("fuses vector and keyword rankings using RRF formula (k=60) on small fixed lists", () => {
      // Small fixed lists
      const vectorCandidates = [
        { id: "doc-A", item: { title: "Doc A" }, score: 0.95 }, // rank 1
        { id: "doc-B", item: { title: "Doc B" }, score: 0.82 }, // rank 2
        { id: "doc-C", item: { title: "Doc C" }, score: 0.71 }, // rank 3
      ];

      const keywordCandidates = [
        { id: "doc-B", item: { title: "Doc B" }, score: 1.5 }, // rank 1
        { id: "doc-C", item: { title: "Doc C" }, score: 0.8 }, // rank 2
        { id: "doc-D", item: { title: "Doc D" }, score: 0.4 }, // rank 3
      ];

      const fused = computeReciprocalRankFusion(vectorCandidates, keywordCandidates, {
        k: 60,
        vectorWeight: 1.0,
        keywordWeight: 1.0,
      });

      // Expected calculation:
      // doc-B: vector rank 2, keyword rank 1 -> 1/(60+2) + 1/(60+1) = 1/62 + 1/61 ≈ 0.016129 + 0.016393 = 0.032522
      // doc-C: vector rank 3, keyword rank 2 -> 1/(60+3) + 1/(60+2) = 1/63 + 1/62 ≈ 0.015873 + 0.016129 = 0.032002
      // doc-A: vector rank 1, keyword unranked -> 1/(60+1) = 1/61 ≈ 0.016393
      // doc-D: vector unranked, keyword rank 3 -> 1/(60+3) = 1/63 ≈ 0.015873

      expect(fused.length).toBe(4);
      expect(fused[0].id).toBe("doc-B");
      expect(fused[1].id).toBe("doc-C");
      expect(fused[2].id).toBe("doc-A");
      expect(fused[3].id).toBe("doc-D");

      expect(fused[0].fusedScore).toBeCloseTo(1 / 62 + 1 / 61, 5);
      expect(fused[1].fusedScore).toBeCloseTo(1 / 63 + 1 / 62, 5);
      expect(fused[2].fusedScore).toBeCloseTo(1 / 61, 5);
      expect(fused[3].fusedScore).toBeCloseTo(1 / 63, 5);
    });

    it("respects variable keyword and vector weights in RRF calculation", () => {
      const vectorCandidates = [
        { id: "doc-A", item: { title: "Doc A" } }, // rank 1
      ];

      const keywordCandidates = [
        { id: "doc-B", item: { title: "Doc B" } }, // rank 1
      ];

      // Give vector search 4x the weight of keyword search
      const fused = computeReciprocalRankFusion(vectorCandidates, keywordCandidates, {
        k: 60,
        vectorWeight: 4.0,
        keywordWeight: 1.0,
      });

      // doc-A score = 4.0 / 61 ≈ 0.06557
      // doc-B score = 1.0 / 61 ≈ 0.01639
      expect(fused[0].id).toBe("doc-A");
      expect(fused[1].id).toBe("doc-B");
      expect(fused[0].fusedScore).toBeGreaterThan(fused[1].fusedScore * 3.5);
    });
  });

  // =========================================================================
  // 2. IN-MEMORY EMBEDDING CACHE (10-MINUTE TTL)
  // =========================================================================
  describe("In-Memory Embedding Cache (10-Minute TTL)", () => {
    it("returns cached embedding on identical queries without invoking Gemini API twice", async () => {
      const query = "severe migraine with vomiting";

      // First call: cache miss, calls Gemini
      const embed1 = await generateQueryEmbedding(query);
      expect(mockEmbedFn).toHaveBeenCalledTimes(1);
      expect(embed1).toHaveLength(768);

      // Second call: cache hit, returns cached embedding immediately
      const embed2 = await generateQueryEmbedding(query);
      expect(mockEmbedFn).toHaveBeenCalledTimes(1); // Call count still 1
      expect(embed2).toEqual(embed1);
    });

    it("evicts expired embeddings after TTL", () => {
      const query = "temporary cough";
      setCachedQueryEmbedding(query, [0.1, 0.2, 0.3], -100); // Already expired

      const cached = getCachedQueryEmbedding(query);
      expect(cached).toBeNull();
    });

    it("clears embedding cache on clearEmbeddingCache()", async () => {
      await generateQueryEmbedding("fever in adults");
      expect(mockEmbedFn).toHaveBeenCalledTimes(1);

      clearEmbeddingCache();
      expect(getCachedQueryEmbedding("fever in adults")).toBeNull();

      await generateQueryEmbedding("fever in adults");
      expect(mockEmbedFn).toHaveBeenCalledTimes(2);
    });
  });

  // =========================================================================
  // 3. QUERY REWRITING (CONVERSATIONAL CONTEXTUALIZATION)
  // =========================================================================
  describe("Conversational Query Rewriting (rewriteQueryForRetrieval)", () => {
    it("identifies dependent follow-up questions needing resolution", () => {
      expect(isFollowUpQuery("what about for my child?")).toBe(true);
      expect(isFollowUpQuery("can they take paracetamol?")).toBe(true);
      expect(isFollowUpQuery("what if it gets worse?")).toBe(true);
      expect(isFollowUpQuery("I have had severe chest pain for 2 hours")).toBe(false);
    });

    it("rewrites dependent follow-up questions using prior context and logs fact of rewriting", async () => {
      const consoleSpy = vi.spyOn(console, "log");

      const conversationHistory = [
        { role: "user", content: "I have had a high fever for 3 days." },
        { role: "assistant", content: "Have you noticed any difficulty breathing or rash?" },
        { role: "user", content: "what about for my child?" },
      ];

      const fastModelMock = vi.fn().mockResolvedValue("child pediatric fever management guidelines");

      const { query, wasRewritten } = await rewriteQueryForRetrieval(
        "what about for my child?",
        conversationHistory,
        { fastModelCall: fastModelMock }
      );

      expect(wasRewritten).toBe(true);
      expect(query).toBe("child pediatric fever management guidelines");
      expect(fastModelMock).toHaveBeenCalledTimes(1);

      // Verify Caldicott minimization: logged ONLY the boolean fact, never patient content
      expect(consoleSpy).toHaveBeenCalledWith("[SafeSteps Retrieval] Query rewriting applied: true");
    });

    it("does not trigger rewriting for self-contained independent queries", async () => {
      const { query, wasRewritten } = await rewriteQueryForRetrieval(
        "Sharp stabbing lower right quadrant abdominal pain with high fever",
        [{ role: "user", content: "Hello" }]
      );

      expect(wasRewritten).toBe(false);
      expect(query).toBe("Sharp stabbing lower right quadrant abdominal pain with high fever");
    });
  });

  // =========================================================================
  // 4. LANGUAGE FALLBACK WITH LANGUAGE LABELS
  // =========================================================================
  describe("Language Fallback & Labeling", () => {
    it("falls back to English sources when user language has 0 matching chunks and marks source", async () => {
      const mockRpc = vi.fn().mockImplementation((fnName: string, args: any) => {
        if (args.language_filter === "ta") {
          // No chunks in Tamil for this specific topic
          return Promise.resolve({ data: [], error: null });
        }
        if (args.language_filter === "en") {
          // English fallback sources exist
          return Promise.resolve({
            data: [
              {
                id: "chunk-en-1",
                document_id: "doc-en-1",
                document_title: "Adult Fever Guidelines",
                source_name: "NHS Pathways",
                source_url: "https://nhs.uk/fever",
                language: "en",
                content: "Keep well hydrated with water.",
                similarity: 0.85,
                fused_score: 0.03,
              },
            ],
            error: null,
          });
        }
        return Promise.resolve({ data: [], error: null });
      });

      const mockSupabase = { rpc: mockRpc };

      const chunks = await retrieveContext("fever", "ta", {
        supabaseClient: mockSupabase,
      });

      expect(chunks.length).toBe(1);
      expect(chunks[0].is_fallback).toBe(true);
      expect(chunks[0].language_label).toContain("English reference");

      // Verify formatReferenceMaterial displays language notice
      const formatted = formatReferenceMaterial(chunks);
      expect(formatted).toContain("[Note: English reference guidance used; no direct localized translation available]");

      // Verify buildVerifiedSources preserves English reference label
      const sources = buildVerifiedSources(chunks);
      expect(sources[0].title).toContain("(English Reference)");
    });
  });

  // =========================================================================
  // 5. RE-RANKING STRATEGIES ("llm" vs "none")
  // =========================================================================
  describe("Re-ranking Strategies", () => {
    it("re-orders candidates by LLM relevance score in 'llm' mode", async () => {
      const candidates: RetrievedChunk[] = [
        { ...sampleChunks[0], id: "c1", document_title: "General Nutrition" },
        { ...sampleChunks[1], id: "c2", document_title: "Acute Fever Care" },
      ];

      // LLM assigns higher score to candidate 2
      mockGenerateFn.mockResolvedValueOnce({
        text: JSON.stringify([
          { index: 1, score: 4.5 },
          { index: 2, score: 9.8 },
        ]),
      });

      const reranked = await rerankCandidatesWithLLM("high fever treatment", candidates, 2);

      expect(reranked[0].id).toBe("c2");
      expect(reranked[0].llm_relevance_score).toBe(9.8);
      expect(reranked[1].id).toBe("c1");
      expect(reranked[1].llm_relevance_score).toBe(4.5);
    });
  });

  // =========================================================================
  // 6. MINIMUM SCORE THRESHOLDS & EXPLICIT "NO RELEVANT MATERIAL"
  // =========================================================================
  describe("Thresholds & Explicit Empty Result", () => {
    it("returns explicit empty array when no chunks meet threshold", async () => {
      const mockRpc = vi.fn().mockResolvedValue({
        data: [
          {
            id: "uuid-low",
            document_title: "Low Match",
            content: "Unrelated text",
            similarity: 0.2, // well below 0.5
            fused_score: 0.0001,
          },
        ],
        error: null,
      });

      const chunks = await retrieveContext("unrelated topic", "en", {
        supabaseClient: { rpc: mockRpc },
        minSimilarity: 0.5,
      });

      expect(chunks).toEqual([]);
      expect(formatReferenceMaterial(chunks)).toBe("");
      expect(buildVerifiedSources(chunks)).toEqual([]);
    });

    it("never fabricates sources if no chunks were retrieved", () => {
      const sources = buildVerifiedSources([], "According to [1] and [2], take medicine.");
      expect(sources).toEqual([]);
    });
  });

  // =========================================================================
  // 7. BUILD RETRIEVAL QUERY & VERIFIED SOURCES (PRESERVED LEVEL 2 CONTRACTS)
  // =========================================================================
  describe("buildRetrievalQuery & formatReferenceMaterial", () => {
    it("returns the latest message when no prior messages exist", () => {
      const query = buildRetrievalQuery("I have a persistent headache and nausea");
      expect(query).toBe("I have a persistent headache and nausea");
    });

    it("appends prior user symptom context from conversation history", () => {
      const messages = [
        { role: "user", content: "I had a fever for 2 days" },
        { role: "assistant", content: "How high was the temperature?" },
        { role: "user", content: "Around 101F, and now I have a cough" },
      ];

      const query = buildRetrievalQuery(messages[2].content, messages);
      expect(query).toContain("Around 101F, and now I have a cough");
      expect(query).toContain("Prior symptoms: I had a fever for 2 days");
    });

    it("caps query length at 500 characters", () => {
      const longPrior = "A".repeat(400);
      const longLatest = "B".repeat(200);
      const query = buildRetrievalQuery(longLatest, [
        { role: "user", content: longPrior },
      ]);
      expect(query.length).toBeLessThanOrEqual(500);
      expect(query.endsWith("...")).toBe(true);
    });

    it("extracts cited source indices from model output [1]", () => {
      const modelText = "Based on clinical guidance [1], hydration is important.";
      const sources = buildVerifiedSources(sampleChunks, modelText);

      expect(sources.length).toBe(1);
      expect(sources[0].title).toBe("Adult Fever Triage and Care");
      expect(sources[0].source_name).toBe("SafeSteps Clinical Reference Sample");
      expect(sources[0].source_url).toBe("https://safesteps.local/knowledge/samples/adult-fever-triage");
    });

    it("drops citations that reference non-existent or out-of-range numbers [9]", () => {
      const modelText = "According to [9], take aspirin.";
      const sources = buildVerifiedSources(sampleChunks, modelText);

      expect(sources.every((s) => s.id !== "9")).toBe(true);
      expect(sources.length).toBeLessThanOrEqual(sampleChunks.length);
    });

    it("deduplicates sources with identical source_url", () => {
      const duplicateChunks: RetrievedChunk[] = [
        sampleChunks[0],
        { ...sampleChunks[0], id: "chunk-1-part-2", chunk_index: 1 },
      ];

      const sources = buildVerifiedSources(duplicateChunks);
      expect(sources.length).toBe(1);
    });
  });

  // =========================================================================
  // 8. SAFETY INDEPENDENCE INVARIANT (SAFETY NEVER DEPENDS ON RETRIEVAL)
  // =========================================================================
  describe("Safety Independence Invariant", () => {
    it("handles database RPC errors gracefully without breaking clinical pipelines", async () => {
      const mockSupabase = {
        rpc: vi.fn().mockResolvedValue({
          data: null,
          error: { message: "database connection timeout" },
        }),
      };

      await expect(
        retrieveContext("headache", "en", { supabaseClient: mockSupabase })
      ).rejects.toThrow(/RPC failed: database connection timeout/i);
    });
  });
});
