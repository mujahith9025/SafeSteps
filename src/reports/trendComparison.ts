/**
 * SafeSteps Multi-Report Comparison & Trend Linking Module
 *
 * Deterministically computes biomarker differences between consecutive reports
 * and provides safe, non-diagnostic comparative educational summaries.
 */

import { normaliseTestName } from "./normalise";
import { checkOutput } from "@/safety/guardrail";
import { getGeminiClient, getGeminiModel } from "@/lib/gemini";

export interface ComparisonItem {
  testName: string;
  previousValue: number | null;
  previousUnit: string | null;
  previousFormatted: string;
  currentValue: number | null;
  currentUnit: string | null;
  currentFormatted: string;
  change: "higher" | "lower" | "same";
  changeLabel: "Higher" | "Lower" | "About the same";
  arrow: "↑" | "↓" | "→";
}

export interface MultiReportComparisonResult {
  hasComparison: boolean;
  previousReportId?: string;
  previousReportTitle?: string;
  previousReportDate?: string;
  comparisons: ComparisonItem[];
  explanation?: string;
}

/**
 * Checks whether report values contain supported longitudinal metrics.
 * Supported: glucose, HbA1c, haemoglobin, weight.
 */
export function getSupportedTrendMetrics(
  values: Array<{ test_name: string }>
): string[] {
  const supported = new Set<string>();

  for (const v of values) {
    const raw = v.test_name.toLowerCase().trim();
    const canon = normaliseTestName(v.test_name);
    const id = canon?.id || "";

    if (
      id.includes("glucose") ||
      raw.includes("glucose") ||
      raw.includes("sugar") ||
      raw === "fbs" ||
      raw === "rbs"
    ) {
      supported.add("Glucose");
    } else if (id === "hba1c" || raw.includes("hba1c") || raw.includes("a1c")) {
      supported.add("HbA1c");
    } else if (
      id === "haemoglobin" ||
      raw.includes("hemoglobin") ||
      raw.includes("haemoglobin") ||
      raw === "hb" ||
      raw === "hgb"
    ) {
      supported.add("Haemoglobin");
    } else if (raw.includes("weight") || raw.includes("body weight")) {
      supported.add("Weight");
    }
  }

  return Array.from(supported);
}

/**
 * Deterministically compares current report values against an earlier report's values.
 * Computes difference arrows ("Higher", "Lower", "About the same") strictly in code.
 */
export function compareWithPreviousReport(
  currentValues: Array<{
    test_name: string;
    value_numeric: number | null;
    unit?: string | null;
  }>,
  previousValues: Array<{
    test_name: string;
    value_numeric: number | null;
    unit?: string | null;
  }>,
  previousMeta?: {
    id?: string;
    title?: string;
    created_at?: string;
  }
): MultiReportComparisonResult {
  if (!currentValues || !previousValues || previousValues.length === 0) {
    return { hasComparison: false, comparisons: [] };
  }

  // Index previous values by normalised canonical ID or lowercased name
  const prevMap = new Map<string, { value_numeric: number | null; unit?: string | null; rawName: string }>();

  for (const prev of previousValues) {
    const canon = normaliseTestName(prev.test_name);
    const key = canon ? canon.id : prev.test_name.toLowerCase().trim();
    prevMap.set(key, {
      value_numeric: prev.value_numeric,
      unit: prev.unit,
      rawName: prev.test_name,
    });
  }

  const comparisons: ComparisonItem[] = [];

  for (const curr of currentValues) {
    if (curr.value_numeric === null || !Number.isFinite(curr.value_numeric)) {
      continue;
    }

    const canon = normaliseTestName(curr.test_name);
    const key = canon ? canon.id : curr.test_name.toLowerCase().trim();
    const prev = prevMap.get(key);

    if (prev && prev.value_numeric !== null && Number.isFinite(prev.value_numeric)) {
      const diff = curr.value_numeric - prev.value_numeric;
      const unit = curr.unit || prev.unit || "";

      let change: "higher" | "lower" | "same";
      let changeLabel: "Higher" | "Lower" | "About the same";
      let arrow: "↑" | "↓" | "→";

      // Relative change tolerance (within 0.5% considered about the same)
      const absPrev = Math.abs(prev.value_numeric);
      const isAboutTheSame = absPrev > 0 ? Math.abs(diff) / absPrev < 0.005 : Math.abs(diff) < 0.01;

      if (isAboutTheSame) {
        change = "same";
        changeLabel = "About the same";
        arrow = "→";
      } else if (diff > 0) {
        change = "higher";
        changeLabel = "Higher";
        arrow = "↑";
      } else {
        change = "lower";
        changeLabel = "Lower";
        arrow = "↓";
      }

      comparisons.push({
        testName: canon?.canonicalName || curr.test_name,
        previousValue: prev.value_numeric,
        previousUnit: prev.unit || null,
        previousFormatted: `${prev.value_numeric} ${unit}`.trim(),
        currentValue: curr.value_numeric,
        currentUnit: curr.unit || null,
        currentFormatted: `${curr.value_numeric} ${unit}`.trim(),
        change,
        changeLabel,
        arrow,
      });
    }
  }

  return {
    hasComparison: comparisons.length > 0,
    previousReportId: previousMeta?.id,
    previousReportTitle: previousMeta?.title,
    previousReportDate: previousMeta?.created_at,
    comparisons,
  };
}

/**
 * Builds safe deterministic fallback explanation of comparative differences.
 */
export function buildSafeComparisonExplanation(comparisons: ComparisonItem[]): string {
  if (comparisons.length === 0) return "";

  const higherItems = comparisons.filter((c) => c.change === "higher");
  const lowerItems = comparisons.filter((c) => c.change === "lower");
  const sameItems = comparisons.filter((c) => c.change === "same");

  const phrases: string[] = [];
  if (higherItems.length > 0) {
    phrases.push(
      `${higherItems.map((c) => c.testName).join(", ")} ${
        higherItems.length === 1 ? "is higher" : "are higher"
      }`
    );
  }
  if (lowerItems.length > 0) {
    phrases.push(
      `${lowerItems.map((c) => c.testName).join(", ")} ${
        lowerItems.length === 1 ? "is lower" : "are lower"
      }`
    );
  }
  if (sameItems.length > 0) {
    phrases.push(
      `${sameItems.map((c) => c.testName).join(", ")} ${
        sameItems.length === 1 ? "is about the same" : "are about the same"
      }`
    );
  }

  return `Compared with your previous report, ${phrases.join(
    "; "
  )}. Your doctor can evaluate these changes in context with your symptoms and health history.`;
}

/**
 * Generates plain-language comparative explanation using Gemini with guardrail safety.
 * RECEIVES ONLY THE COMPUTED DIFFERENCES. NEVER DIAGNOSES OR STATES A CAUSE.
 */
export async function explainComparisonDifferences(
  comparisons: ComparisonItem[],
  language: string = "en",
  overrideModelCall?: (prompt: string, systemInstruction?: string) => Promise<string>
): Promise<string> {
  if (comparisons.length === 0) {
    return "";
  }

  const safeFallback = buildSafeComparisonExplanation(comparisons);

  // Format pre-computed differences ONLY
  const diffSummary = comparisons
    .map(
      (c) =>
        `- ${c.testName}: Previous ${c.previousFormatted}, Current ${c.currentFormatted} (${c.changeLabel})`
    )
    .join("\n");

  const systemInstruction = `You are the SafeSteps Clinical Report Comparative Explainer.
Explain the longitudinal biomarker changes calmly and educationally in 2-3 short sentences.
You receive PRE-COMPUTED differences between consecutive tests.

CRITICAL SAFETY INVARIANTS:
1. NEVER diagnose a disease, condition, illness, or cause.
2. NEVER say "This means you have...", "caused by...", or suggest a condition.
3. NEVER prescribe or recommend medication.
4. Only describe what the changes show in general, factual terms (e.g. trending higher or lower).
5. Always remind the patient to discuss these differences with their doctor.`;

  const userPrompt = `Language: ${language}\n\nPre-computed differences between patient's laboratory tests:\n${diffSummary}\n\nProvide a calm, non-diagnostic comparative explanation.`;

  try {
    let responseText = "";

    if (overrideModelCall) {
      responseText = await overrideModelCall(userPrompt, systemInstruction);
    } else {
      const client = getGeminiClient();
      const model = getGeminiModel();

      const response = await client.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [{ text: userPrompt }],
          },
        ],
        config: {
          systemInstruction,
          temperature: 0.1,
        },
      });

      responseText = response.text || "";
    }

    const trimmed = responseText.trim();
    if (!trimmed) {
      return safeFallback;
    }

    // Verify against safety guardrails
    const check = checkOutput(trimmed);
    if (!check.safe) {
      console.warn(
        `[MultiReportComparison] Guardrail blocked comparison explanation (${check.reason}). Using fallback.`
      );
      return safeFallback;
    }

    return trimmed;
  } catch {
    return safeFallback;
  }
}
