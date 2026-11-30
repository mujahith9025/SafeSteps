/**
 * Machine Learning Emergency Classifier (Experimental)
 *
 * Evaluates user messages using an exported character n-gram TF-IDF Logistic Regression model.
 * Designed for research and evaluation purposes.
 *
 * SAFETY INVARIANT:
 * This model is wired ONLY as an additive signal:
 *   emergency = rules OR (ML_EMERGENCY=on AND probability >= threshold)
 * It can ONLY escalate potential emergencies; it can NEVER override, dismiss, or
 * downgrade an emergency identified by deterministic clinical safety rules.
 *
 * DISCLAIMER:
 * This is an experimental classifier trained on a synthetic dataset for comparative
 * evaluation. It does NOT claim or provide medical-grade diagnostic accuracy.
 */

import modelData from "./data/ml_emergency_model.json";

export interface MLEmergencyResult {
  isEmergency: boolean;
  probability: number;
  threshold: number;
  reason?: string;
}

interface ModelExport {
  model_type: string;
  analyzer: string;
  ngram_range: [number, number];
  threshold: number;
  intercept: number;
  features: Record<string, [number, number]>; // [weight, idf]
  metadata?: {
    num_features: number;
    train_samples: number;
    target_recall: string;
  };
}

const typedModel = modelData as unknown as ModelExport;

/**
 * Checks whether the experimental ML emergency classifier flag is enabled.
 */
export function isMLEmergencyEnabled(): boolean {
  return process.env.ML_EMERGENCY === "on";
}

/**
 * Extracts character n-grams with word boundaries ('char_wb' analyzer equivalent)
 * matches scikit-learn's TfidfVectorizer(analyzer='char_wb', ngram_range=(3, 5)).
 */
export function extractCharWbNgrams(
  text: string,
  minN: number = 3,
  maxN: number = 5
): Map<string, number> {
  const counts = new Map<string, number>();
  if (!text) return counts;

  const normalized = text.toLowerCase().trim();
  if (!normalized) return counts;

  // Split on whitespace matching Python's text.split()
  const words = normalized.split(/\s+/);

  for (const word of words) {
    if (!word) continue;
    const padded = ` ${word} `;
    const len = padded.length;

    for (let n = minN; n <= maxN; n++) {
      for (let i = 0; i <= len - n; i++) {
        const gram = padded.substring(i, i + n);
        counts.set(gram, (counts.get(gram) || 0) + 1);
      }
    }
  }

  return counts;
}

/**
 * Predicts the probability of an acute medical emergency using the pre-trained weights.
 *
 * Evaluates:
 * 1. Term frequency of character n-grams in the input
 * 2. TF-IDF vector: v_i = tf_i * idf_i
 * 3. L2 Normalization: x_i = v_i / ||v||_2
 * 4. Decision score: z = intercept + sum(w_i * x_i)
 * 5. Logistic Sigmoid: p = 1 / (1 + exp(-z))
 */
export function predictEmergencyML(text: string): MLEmergencyResult {
  const threshold = typedModel.threshold || 0.3;
  const intercept = typedModel.intercept || 0;
  const features = typedModel.features || {};

  if (!text || !text.trim()) {
    const defaultProb = 1 / (1 + Math.exp(-intercept));
    return {
      isEmergency: defaultProb >= threshold,
      probability: defaultProb,
      threshold,
    };
  }

  const ngrams = extractCharWbNgrams(
    text,
    typedModel.ngram_range[0],
    typedModel.ngram_range[1]
  );

  let sumSq = 0;
  let dotProduct = 0;

  for (const [gram, count] of ngrams.entries()) {
    const feat = features[gram];
    if (feat) {
      const weight = feat[0];
      const idf = feat[1];
      const val = count * idf;

      sumSq += val * val;
      dotProduct += weight * val;
    }
  }

  let z = intercept;
  if (sumSq > 0) {
    const norm = Math.sqrt(sumSq);
    z = intercept + dotProduct / norm;
  }

  // Logistic sigmoid function
  const probability = 1 / (1 + Math.exp(-z));
  const isEmergency = probability >= threshold;

  return {
    isEmergency,
    probability,
    threshold,
    reason: isEmergency
      ? `Experimental ML emergency classifier indicated elevated acute risk (score: ${(probability * 100).toFixed(1)}%, threshold: ${(threshold * 100).toFixed(0)}%).`
      : undefined,
  };
}
