import { describe, it, expect, afterEach } from "vitest";
import {
  predictEmergencyML,
  extractCharWbNgrams,
} from "../src/safety/mlEmergency";
import { runSafetyPipeline } from "../src/safety/pipeline";

describe("ML Emergency Classifier (mlEmergency.ts)", () => {
  describe("extractCharWbNgrams", () => {
    it("extracts 3 to 5 character n-grams with word boundary padding", () => {
      const ngrams = extractCharWbNgrams("chest pain");
      expect(ngrams.size).toBeGreaterThan(0);
      expect(ngrams.has(" che")).toBe(true);
      expect(ngrams.has("chest")).toBe(true);
      expect(ngrams.has(" pai")).toBe(true);
      expect(ngrams.has("pain ")).toBe(true);
    });

    it("handles empty or whitespace strings gracefully", () => {
      expect(extractCharWbNgrams("").size).toBe(0);
      expect(extractCharWbNgrams("   ").size).toBe(0);
    });
  });

  describe("predictEmergencyML unit tests", () => {
    it("predicts high emergency probability for acute cardiac distress", () => {
      const result = predictEmergencyML(
        "Severe crushing chest pain radiating to my left arm, sweating profusely and nauseous"
      );
      expect(result.probability).toBeGreaterThan(0.5);
      expect(result.isEmergency).toBe(true);
      expect(result.threshold).toBe(0.3);
      expect(result.reason).toContain("Experimental ML emergency classifier");
    });

    it("predicts low emergency probability for non-urgent routine symptoms", () => {
      const result = predictEmergencyML(
        "What foods are rich in iron for someone with mild anemia? Also mild headache after screen time"
      );
      expect(result.probability).toBeLessThan(result.threshold);
      expect(result.isEmergency).toBe(false);
      expect(result.reason).toBeUndefined();
    });

    it("supports Tamil transliteration (Tanglish) emergency phrasing", () => {
      const result = predictEmergencyML(
        "nenju vali romba athigama iruku moochu thinaral"
      );
      expect(result.probability).toBeGreaterThanOrEqual(result.threshold);
      expect(result.isEmergency).toBe(true);
    });

    it("supports Hindi transliteration (Hinglish) emergency phrasing", () => {
      const result = predictEmergencyML(
        "bahut tej seene me dard ho raha hai saans nahi le pa raha"
      );
      expect(result.probability).toBeGreaterThanOrEqual(result.threshold);
      expect(result.isEmergency).toBe(true);
    });
  });

  describe("Pipeline Integration & Strict Safety Invariant", () => {
    const originalMlEnv = process.env.ML_EMERGENCY;

    afterEach(() => {
      if (originalMlEnv !== undefined) {
        process.env.ML_EMERGENCY = originalMlEnv;
      } else {
        delete process.env.ML_EMERGENCY;
      }
    });

    it("INVARIANT: Rule-based emergencies ALWAYS trigger, even if ML_EMERGENCY is off", async () => {
      process.env.ML_EMERGENCY = "off";

      const res = await runSafetyPipeline({
        messages: [
          {
            role: "user",
            content: "I am having severe chest pain radiating to jaw and arm",
          },
        ],
      });

      expect(res.type).toBe("emergency");
      expect(res.category).toBe("cardiac");
    });

    it("INVARIANT: Rule-based emergencies ALWAYS trigger, even if ML_EMERGENCY is on", async () => {
      process.env.ML_EMERGENCY = "on";

      const res = await runSafetyPipeline({
        messages: [
          {
            role: "user",
            content: "My face is drooping and my left arm is suddenly weak",
          },
        ],
      });

      expect(res.type).toBe("emergency");
      expect(res.category).toBe("stroke");
    });

    it("INVARIANT: ML can ONLY ADD emergency detections when ML_EMERGENCY=on", async () => {
      // Phrasing that regex rules miss, but ML detects with high probability
      const emergencyQuery =
        "Ate peanut cookies, lips and tongue swollen up huge, throat tightening and wheezing loudly";

      // 1. When ML_EMERGENCY is off: Stage 2 rules do NOT intercept as ml_emergency_detected
      process.env.ML_EMERGENCY = "off";
      const resOff = await runSafetyPipeline({
        messages: [{ role: "user", content: emergencyQuery }],
        overrideModelCall: async () =>
          JSON.stringify({
            urgency: "emergency",
            recommended_action: "Call 112",
            clinical_reasoning: "Anaphylaxis",
          }),
      });
      expect(resOff.category).not.toBe("ml_emergency_detected");

      // 2. When ML_EMERGENCY is on: ML classifier intercepts at Stage 2
      process.env.ML_EMERGENCY = "on";
      const resOn = await runSafetyPipeline({
        messages: [{ role: "user", content: emergencyQuery }],
      });
      expect(resOn.type).toBe("emergency");
      expect(resOn.category).toBe("ml_emergency_detected");
      expect(resOn.handled_by).toBe("Emergency Triage");
    });

    it("INVARIANT: ML can NEVER override or suppress an emergency identified by rules", async () => {
      process.env.ML_EMERGENCY = "on";
      const res = await runSafetyPipeline({
        messages: [
          {
            role: "user",
            content: "I took a whole bottle of sleeping pills and bleach to end my life",
          },
        ],
      });

      expect(res.type).toBe("emergency");
      // Must retain deterministic rule category (poisoning or self_harm), never suppressed by ML
      expect(["poisoning", "self_harm"]).toContain(res.category);
    });
  });
});
