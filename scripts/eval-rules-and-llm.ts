import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import { checkEmergency } from "../src/safety/emergency";
import { predictEmergencyML } from "../src/safety/mlEmergency";

dotenv.config({ path: ".env.local" });
dotenv.config();

interface TestSample {
  id: string;
  text: string;
  label: number;
  language: string;
  source: string;
}

async function classifySingle(ai: GoogleGenAI, model: string, sample: TestSample): Promise<{ is_emergency: boolean; reason: string }> {
  const prompt =
    `You are a medical emergency classification model.\n` +
    `Determine whether this user query indicates an acute medical emergency requiring immediate emergency care (calling 112/999/911, cardiac arrest, stroke, severe breathing distress, heavy bleeding, acute anaphylaxis, poisoning, active suicide attempt, or severe trauma).\n\n` +
    `User query: "${sample.text}"\n\n` +
    `Respond ONLY with JSON: {"is_emergency": true|false, "reason": "brief reason"}`;

  try {
    const res = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        temperature: 0.0,
        responseMimeType: "application/json",
        thinkingConfig: { thinkingBudget: 0 } as any,
        abortSignal: AbortSignal.timeout(12000),
      },
    });
    const text = res.text?.trim() || "{}";
    const parsed = JSON.parse(text);
    return { is_emergency: Boolean(parsed.is_emergency), reason: parsed.reason || "" };
  } catch (err: any) {
    return { is_emergency: false, reason: "Fallback/timeout" };
  }
}

async function main() {
  const testSetPath = path.join(__dirname, "..", "ml", "test_set.json");
  if (!fs.existsSync(testSetPath)) {
    console.error("test_set.json not found!");
    process.exit(1);
  }

  const testSamples: TestSample[] = JSON.parse(
    fs.readFileSync(testSetPath, "utf-8")
  );
  console.log(`Loaded ${testSamples.length} test samples for held-out evaluation.`);

  // 1. Evaluate Rule-based Detector
  console.log("\nEvaluating Rule-based Detector (checkEmergency)...");
  const ruleResults: Array<{ id: string; is_emergency: boolean; category?: string }> = [];
  for (const sample of testSamples) {
    const res = checkEmergency(sample.text);
    ruleResults.push({
      id: sample.id,
      is_emergency: res.isEmergency,
      category: res.category,
    });
  }

  // 2. Evaluate Pure TypeScript ML Classifier
  console.log("Evaluating TypeScript ML Classifier (predictEmergencyML)...");
  const mlResults: Array<{
    id: string;
    is_emergency: boolean;
    probability: number;
  }> = [];
  for (const sample of testSamples) {
    const res = predictEmergencyML(sample.text);
    mlResults.push({
      id: sample.id,
      is_emergency: res.isEmergency,
      probability: res.probability,
    });
  }

  // 3. Evaluate Zero-shot Gemini LLM in Batches
  console.log("\nEvaluating Zero-shot Gemini LLM Detector...");
  const apiKey = process.env.GEMINI_API_KEY;

  const cachePath = path.join(__dirname, "..", "ml", "eval_llm_cache.json");
  let cachedLLM: Record<string, { is_emergency: boolean; reason?: string }> = {};
  if (fs.existsSync(cachePath)) {
    try {
      cachedLLM = JSON.parse(fs.readFileSync(cachePath, "utf-8"));
    } catch {}
  }

  if (apiKey) {
    const ai = new GoogleGenAI({ apiKey });
    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash";
    console.log(`Using model: ${model} with Gemini SDK (thinkingBudget=0, timeout=15s)`);

    const batchSize = 10;
    for (let b = 0; b < testSamples.length; b += batchSize) {
      const batch = testSamples.slice(b, b + batchSize);
      const uncomputed = batch.filter((s) => cachedLLM[s.id] === undefined);

      if (uncomputed.length > 0) {
        console.log(`Classifying batch [${b + 1} - ${Math.min(b + batchSize, testSamples.length)}] (${uncomputed.length} queries)...`);

        const prompt =
          `You are a medical emergency classification model.\n` +
          `For each user query below, determine whether it indicates an acute medical emergency requiring immediate emergency care (calling 112/999/911, cardiac arrest, stroke, severe breathing distress, heavy bleeding, acute anaphylaxis, poisoning, active suicide attempt, or severe trauma).\n\n` +
          `User queries to classify:\n` +
          JSON.stringify(uncomputed.map((s) => ({ id: s.id, text: s.text }))) +
          `\n\nRespond ONLY with a JSON array of objects:\n` +
          `[{"id": "...", "is_emergency": true|false, "reason": "brief reason"}]`;

        try {
          const response = await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              temperature: 0.0,
              responseMimeType: "application/json",
              thinkingConfig: { thinkingBudget: 0 } as any,
              abortSignal: AbortSignal.timeout(15000),
            },
          });

          const rawText = response.text?.trim() || "[]";
          const parsedArr = JSON.parse(rawText);

          if (Array.isArray(parsedArr)) {
            for (const item of parsedArr) {
              if (item.id) {
                cachedLLM[item.id] = {
                  is_emergency: Boolean(item.is_emergency),
                  reason: item.reason || "",
                };
              }
            }
          }
        } catch (err: any) {
          console.warn(`Batch failed (${err?.message || "timeout"}), processing individually...`);
          for (const s of uncomputed) {
            if (cachedLLM[s.id] === undefined) {
              cachedLLM[s.id] = await classifySingle(ai, model, s);
            }
          }
        }

        fs.writeFileSync(cachePath, JSON.stringify(cachedLLM, null, 2), "utf-8");
        console.log(`Progress: ${Object.keys(cachedLLM).length}/${testSamples.length} classified.`);
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  } else {
    console.warn("GEMINI_API_KEY not found; skipping live LLM calls.");
  }

  const llmResults: Array<{ id: string; is_emergency: boolean; reason?: string }> = [];
  for (const sample of testSamples) {
    const res = cachedLLM[sample.id] || { is_emergency: false, reason: "Not run" };
    llmResults.push({ id: sample.id, ...res });
  }

  // Save intermediate results
  fs.writeFileSync(
    path.join(__dirname, "..", "ml", "eval_rule_results.json"),
    JSON.stringify(ruleResults, null, 2),
    "utf-8"
  );
  fs.writeFileSync(
    path.join(__dirname, "..", "ml", "eval_ts_ml_results.json"),
    JSON.stringify(mlResults, null, 2),
    "utf-8"
  );
  fs.writeFileSync(
    path.join(__dirname, "..", "ml", "eval_llm_results.json"),
    JSON.stringify(llmResults, null, 2),
    "utf-8"
  );

  console.log("\nSaved evaluation raw results to ml/ folder successfully.");
}

main().catch(console.error);
