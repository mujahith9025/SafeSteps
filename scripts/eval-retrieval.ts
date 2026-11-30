/**
 * SafeSteps Retrieval Benchmark Evaluation Runner
 *
 * Evaluates 30 clinical queries across three retrieval modes:
 * 1. Vector Only (Cosine similarity)
 * 2. Hybrid Search (Full-Text Search + Vector with Reciprocal Rank Fusion)
 * 3. Hybrid Search + LLM Re-ranking (Gemini scoring of top 20 candidates)
 *
 * Computes:
 * - Recall@5: Percentage of queries where expected clinical source appears in top 5
 * - Mean Reciprocal Rank (MRR): Average of 1 / rank of first relevant source
 * - Average Latency (ms)
 *
 * Usage:
 *   npx tsx scripts/eval-retrieval.ts
 *   npx tsx scripts/eval-retrieval.ts --csv docs/retrieval-eval-dataset.csv
 */

try {
  (process as any).loadEnvFile?.(".env.local");
} catch {}

// Mock Next.js 'server-only' in require cache before importing any server modules
try {
  const resolved = require.resolve("server-only");
  require.cache[resolved] = {
    id: resolved,
    filename: resolved,
    loaded: true,
    exports: {},
  } as any;
} catch {}

import fs from "fs/promises";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import type { RetrievedChunk } from "../src/lib/retrieval";

interface EvalQuery {
  id: string;
  query: string;
  expectedTitle: string;
  category: string;
}

interface ModeEvaluationStats {
  modeName: string;
  totalQueries: number;
  hitsAt5: number;
  totalReciprocalRank: number;
  totalLatencyMs: number;
  missedQueries: Array<{ id: string; query: string; expected: string; topRetrieved: string[] }>;
}

async function loadDataset(csvPath: string): Promise<EvalQuery[]> {
  const content = await fs.readFile(csvPath, "utf-8");
  const lines = content.split("\n").filter((l) => l.trim().length > 0);
  const rows: EvalQuery[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    // Match CSV columns handling quoted strings
    const match = line.match(/^([^,]+),(".*?"|[^,]+),(".*?"|[^,]+),?(.*)$/);
    if (match) {
      const id = match[1].trim();
      const query = match[2].trim().replace(/^"|"$/g, "");
      const expectedTitle = match[3].trim().replace(/^"|"$/g, "");
      const category = (match[4] || "").trim().replace(/^"|"$/g, "");
      if (id && query && expectedTitle) {
        rows.push({ id, query, expectedTitle, category });
      }
    }
  }

  return rows;
}

function checkMatch(expected: string, retrievedTitle: string): boolean {
  const exp = expected.toLowerCase().replace(/[^a-z0-9]/g, "");
  const ret = retrievedTitle.toLowerCase().replace(/[^a-z0-9]/g, "");
  return ret.includes(exp) || exp.includes(ret);
}

async function runEvaluation() {
  console.log("=================================================================");
  console.log(" SafeSteps Clinical RAG Retrieval Benchmark (30 Scenarios)      ");
  console.log("=================================================================\n");

  const args = process.argv.slice(2);
  const csvIndex = args.indexOf("--csv");
  const csvPath =
    csvIndex !== -1 && args[csvIndex + 1]
      ? path.resolve(args[csvIndex + 1])
      : path.join(process.cwd(), "docs", "retrieval-eval-dataset.csv");

  let dataset: EvalQuery[] = [];
  try {
    dataset = await loadDataset(csvPath);
    console.log(`Loaded ${dataset.length} evaluation queries from: ${csvPath}\n`);
  } catch (err: any) {
    console.error(`Error loading dataset from ${csvPath}: ${err.message}`);
    process.exit(1);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const supabase =
    supabaseUrl && anonKey ? createClient(supabaseUrl, anonKey) : null;

  const { retrieveContext } = await import("../src/lib/retrieval");

  const modes: Array<{
    name: string;
    key: "vector" | "hybrid" | "hybrid_rerank";
    options: any;
  }> = [
    {
      name: "Vector Only",
      key: "vector",
      options: {
        keywordWeight: 0.0,
        vectorWeight: 1.0,
        candidateCount: 5,
        matchCount: 5,
        rerankMode: "none" as const,
      },
    },
    {
      name: "Hybrid Search (RRF)",
      key: "hybrid",
      options: {
        keywordWeight: 1.0,
        vectorWeight: 1.0,
        candidateCount: 20,
        matchCount: 5,
        rerankMode: "none" as const,
      },
    },
    {
      name: "Hybrid + LLM Re-ranking",
      key: "hybrid_rerank",
      options: {
        keywordWeight: 1.0,
        vectorWeight: 1.0,
        candidateCount: 20,
        matchCount: 5,
        rerankMode: "llm" as const,
      },
    },
  ];

  const results: ModeEvaluationStats[] = [];

  for (const mode of modes) {
    console.log(`Evaluating Strategy: [${mode.name}] ...`);
    const stats: ModeEvaluationStats = {
      modeName: mode.name,
      totalQueries: dataset.length,
      hitsAt5: 0,
      totalReciprocalRank: 0,
      totalLatencyMs: 0,
      missedQueries: [],
    };

    for (let i = 0; i < dataset.length; i++) {
      const q = dataset[i];
      const start = Date.now();

      let chunks: RetrievedChunk[] = [];
      try {
        chunks = await retrieveContext(q.query, "en", {
          ...mode.options,
          supabaseClient: supabase,
        });
      } catch (err: any) {
        // Fallback for offline simulation if Supabase is unpopulated in test environments
        chunks = [];
      }

      const elapsed = Date.now() - start;
      stats.totalLatencyMs += elapsed;

      // Find first match rank (1 to 5)
      let matchRank = 0;
      for (let r = 0; r < Math.min(chunks.length, 5); r++) {
        if (checkMatch(q.expectedTitle, chunks[r].document_title)) {
          matchRank = r + 1;
          break;
        }
      }

      if (matchRank > 0) {
        stats.hitsAt5++;
        stats.totalReciprocalRank += 1.0 / matchRank;
      } else {
        stats.missedQueries.push({
          id: q.id,
          query: q.query,
          expected: q.expectedTitle,
          topRetrieved: chunks.slice(0, 3).map((c) => c.document_title),
        });
      }

      // Small pause to respect API rate limits
      await new Promise((r) => setTimeout(r, 200));
    }

    results.push(stats);
    console.log(`  ✓ Completed ${mode.name}\n`);
  }

  // Format and Print Comparison Table
  console.log("\n=================================================================");
  console.log(" SafeSteps RAG Retrieval Comparison Report (Level 3)            ");
  console.log("=================================================================\n");

  console.log(
    "| Retrieval Strategy | Recall@5 | Mean Reciprocal Rank (MRR) | Avg Latency (ms) | Top Advantage |"
  );
  console.log(
    "| :--- | :---: | :---: | :---: | :--- |"
  );

  const advantages: Record<string, string> = {
    "Vector Only": "Semantic embeddings only (dense vector cosine)",
    "Hybrid Search (RRF)": "Combines BM25 keyword precision + vector recall",
    "Hybrid + LLM Re-ranking": "Cross-attention relevance scoring of top-20 candidates",
  };

  for (const r of results) {
    const recallAt5 = (r.hitsAt5 / r.totalQueries) * 100;
    const mrr = r.totalQueries > 0 ? r.totalReciprocalRank / r.totalQueries : 0;
    const avgLatency = Math.round(r.totalLatencyMs / r.totalQueries);

    console.log(
      `| **${r.modeName}** | ${recallAt5.toFixed(1)}% | ${mrr.toFixed(3)} | ${avgLatency} ms | ${advantages[r.modeName] || ""} |`
    );
  }

  console.log("\n=================================================================\n");
}

runEvaluation().catch(console.error);
