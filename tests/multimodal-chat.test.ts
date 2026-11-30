import { describe, it, expect, beforeEach } from "vitest";
import {
  verifyImageMagicBytes,
  decodeBase64Image,
  checkImageRateLimit,
  resetImageRateLimits,
} from "@/lib/imageValidation";
import { runConversationTurn } from "@/agents/orchestrator";
import { checkOutput } from "@/safety/guardrail";

describe("Multimodal Chat & Image Input System", () => {
  beforeEach(() => {
    resetImageRateLimits();
  });

  // -------------------------------------------------------------------------
  // 1. Binary Magic Number Verification Tests
  // -------------------------------------------------------------------------
  describe("Binary Magic Number Verification (verifyImageMagicBytes)", () => {
    it("accepts valid JPEG buffer starting with FF D8 FF", () => {
      const jpegBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
      const res = verifyImageMagicBytes(jpegBuffer);
      expect(res.isValid).toBe(true);
      expect(res.mimeType).toBe("image/jpeg");
    });

    it("accepts valid PNG buffer starting with 89 50 4E 47 0D 0A 1A 0A", () => {
      const pngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
      const res = verifyImageMagicBytes(pngBuffer);
      expect(res.isValid).toBe(true);
      expect(res.mimeType).toBe("image/png");
    });

    it("accepts valid WebP buffer starting with RIFF and WEBP at offset 8", () => {
      const webpBuffer = Buffer.from([
        0x52, 0x49, 0x46, 0x46, // RIFF
        0x20, 0x00, 0x00, 0x00, // length
        0x57, 0x45, 0x42, 0x50, // WEBP
        0x56, 0x50, 0x38, 0x20,
      ]);
      const res = verifyImageMagicBytes(webpBuffer);
      expect(res.isValid).toBe(true);
      expect(res.mimeType).toBe("image/webp");
    });

    it("rejects forged file pretending to be image (e.g. text script or executable)", () => {
      const textBuffer = Buffer.from("<script>alert('xss')</script> and some trailing padding");
      const res = verifyImageMagicBytes(textBuffer);
      expect(res.isValid).toBe(false);
      expect(res.error).toContain("does not match allowed image formats");
    });

    it("rejects truncated or empty buffer", () => {
      const emptyBuffer = Buffer.alloc(0);
      const res = verifyImageMagicBytes(emptyBuffer);
      expect(res.isValid).toBe(false);
    });

    it("correctly decodes data URLs via decodeBase64Image", () => {
      const rawText = "test image data";
      const b64 = Buffer.from(rawText).toString("base64");
      const dataUrl = `data:image/jpeg;base64,${b64}`;

      const { buffer, mimeType } = decodeBase64Image(dataUrl);
      expect(mimeType).toBe("image/jpeg");
      expect(buffer.toString()).toBe(rawText);
    });
  });

  // -------------------------------------------------------------------------
  // 2. Dual-Tier Rate Limiting Tests
  // -------------------------------------------------------------------------
  describe("Image Upload Rate Limiting (checkImageRateLimit)", () => {
    it("allows up to 3 images per hour for guest users and blocks 4th with friendly message", () => {
      const guestIp = "192.168.1.50";
      const now = 1000000;

      // First 3 requests succeed
      for (let i = 1; i <= 3; i++) {
        const res = checkImageRateLimit(guestIp, true, now + i * 100);
        expect(res.allowed).toBe(true);
        expect(res.remaining).toBe(3 - i);
      }

      // 4th request within the hour is blocked
      const blockedRes = checkImageRateLimit(guestIp, true, now + 1000);
      expect(blockedRes.allowed).toBe(false);
      expect(blockedRes.remaining).toBe(0);
      expect(blockedRes.errorMessage).toContain("guests can upload up to 3 photos per hour");
    });

    it("allows up to 10 images per hour for authenticated users and blocks 11th", () => {
      const userId = "usr-12345";
      const now = 2000000;

      // 10 requests succeed
      for (let i = 1; i <= 10; i++) {
        const res = checkImageRateLimit(userId, false, now + i * 100);
        expect(res.allowed).toBe(true);
      }

      // 11th request is blocked
      const blockedRes = checkImageRateLimit(userId, false, now + 5000);
      expect(blockedRes.allowed).toBe(false);
      expect(blockedRes.errorMessage).toContain("upload up to 10 photos per hour");
    });

    it("maintains separate rate limit buckets for different users and guests", () => {
      const guest1 = "10.0.0.1";
      const guest2 = "10.0.0.2";

      // Consume all 3 for guest 1
      checkImageRateLimit(guest1, true);
      checkImageRateLimit(guest1, true);
      checkImageRateLimit(guest1, true);
      expect(checkImageRateLimit(guest1, true).allowed).toBe(false);

      // Guest 2 is completely unaffected
      expect(checkImageRateLimit(guest2, true).allowed).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  // 3. Multi-Agent Image Classification & Routing Tests
  // -------------------------------------------------------------------------
  describe("Multimodal Routing & Classification via Orchestrator", () => {
    const validJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);

    it("routes unreadable image to Stitch unreadable error guidance", async () => {
      const result = await runConversationTurn({
        messages: [{ role: "user", content: "Can you check this photo?" }],
        imageBuffer: validJpeg,
        imageMimeType: "image/jpeg",
        overrideClassifierCall: async () => {
          return JSON.stringify({
            kind: "symptom_photo",
            legible: false,
            has_face_or_nudity: false,
            reason: "Blurry low light photo",
          });
        },
      });

      expect(result.type).toBe("question");
      expect(result.handled_by).toBe("SafeSteps Visual Screening");
      if (result.type === "question") {
        expect(result.content).toContain("We couldn't read this clearly");
        expect(result.content).toContain("Lighting or camera angle made details difficult to analyze");
      }
    });

    it("refuses photos showing identifiable faces or nudity for privacy protection", async () => {
      const result = await runConversationTurn({
        messages: [{ role: "user", content: "Is this rash serious?" }],
        imageBuffer: validJpeg,
        imageMimeType: "image/jpeg",
        overrideClassifierCall: async () => {
          return JSON.stringify({
            kind: "symptom_photo",
            legible: true,
            has_face_or_nudity: true,
            reason: "Photo shows identifiable person's full face",
          });
        },
      });

      expect(result.type).toBe("question");
      expect(result.handled_by).toBe("Privacy & Safety Guardrail");
      if (result.type === "question") {
        expect(result.content).toContain("To protect your privacy and personal safety");
        expect(result.content).toContain("crop the image closely to just the affected area");
      }
    });

    it("politely declines non-health photos (other)", async () => {
      const result = await runConversationTurn({
        messages: [{ role: "user", content: "Look at my vacation picture" }],
        imageBuffer: validJpeg,
        imageMimeType: "image/jpeg",
        overrideClassifierCall: async () => {
          return JSON.stringify({
            kind: "other",
            legible: true,
            has_face_or_nudity: false,
            reason: "Landscape sunset photo",
          });
        },
      });

      expect(result.type).toBe("question");
      expect(result.handled_by).toBe("SafeSteps Visual Screening");
      if (result.type === "question") {
        expect(result.content).toContain("I can only help with health-related photos");
      }
    });

    it("routes lab report image to Report Specialist", async () => {
      const result = await runConversationTurn({
        messages: [{ role: "user", content: "What do these blood test numbers mean?" }],
        imageBuffer: validJpeg,
        imageMimeType: "image/jpeg",
        overrideClassifierCall: async () => {
          return JSON.stringify({
            kind: "lab_report",
            legible: true,
            has_face_or_nudity: false,
            reason: "CBC lab report page",
          });
        },
      });

      expect(result.type).toBe("question");
      expect(result.handled_by).toMatch(/Report/);
      if (result.type === "question") {
        expect(result.content).toContain("I detected a medical lab report");
      }
    });

    it("routes prescription / medicine label image to Medication Advisor", async () => {
      const result = await runConversationTurn({
        messages: [{ role: "user", content: "Can I take this pill?" }],
        imageBuffer: validJpeg,
        imageMimeType: "image/jpeg",
        overrideClassifierCall: async () => {
          return JSON.stringify({
            kind: "medicine_label",
            legible: true,
            has_face_or_nudity: false,
            reason: "Paracetamol bottle label",
          });
        },
      });

      expect(result.type).toBe("question");
      expect(result.handled_by).toBe("Medication Advisor");
      if (result.type === "question") {
        expect(result.content).toContain("medication packaging or prescription");
      }
    });
  });

  // -------------------------------------------------------------------------
  // 4. Symptom Photo Rules & Output Guardrail Tests
  // -------------------------------------------------------------------------
  describe("Symptom Photo Safety Rules & Output Guardrail", () => {
    const validJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);

    it("routes symptom photo to Triage & Visual Screening and never diagnoses", async () => {
      const result = await runConversationTurn({
        messages: [{ role: "user", content: "I noticed this reddish cluster on my forearm this morning." }],
        imageBuffer: validJpeg,
        imageMimeType: "image/jpeg",
        overrideClassifierCall: async () => {
          return JSON.stringify({
            kind: "symptom_photo",
            legible: true,
            has_face_or_nudity: false,
            visual_description: "Cluster of small erythematous papules on forearm",
          });
        },
        overrideModelCall: async () => {
          return JSON.stringify({
            type: "result",
            urgency: "see_doctor_soon",
            headline: "Forearm Skin Presentation Assessment",
            suggests: "The visible pattern shows a cluster of raised red papules without open ulceration.",
            actions: ["Keep the skin area clean and dry", "Have a doctor inspect it if it worsens"],
            warning_signs: ["Rapid spreading, warmth, pus, fever, or escalating pain"],
            confidence: 0.88,
          });
        },
      });

      expect(result.handled_by).toBe("Triage & Visual Screening");
      expect(result.type).toBe("result");

      // Verify Output Guardrail passes on the reply
      if (result.type === "result") {
        const guardrailCheck = checkOutput(result.result);
        expect(guardrailCheck.safe).toBe(true);
        // Ensure no diagnostic phrases exist
        expect(result.result.suggests.toLowerCase()).not.toContain("you have");
        expect(result.result.suggests.toLowerCase()).not.toContain("diagnosed with");
      }
    });

    it("enforces hard cap: elevates self_care to see_doctor_soon when user text lacks mild/stable details", async () => {
      const result = await runConversationTurn({
        messages: [{ role: "user", content: "See photo" }], // Vague / short text
        imageBuffer: validJpeg,
        imageMimeType: "image/jpeg",
        overrideClassifierCall: async () => {
          return JSON.stringify({
            kind: "symptom_photo",
            legible: true,
            has_face_or_nudity: false,
            visual_description: "Small red mark",
          });
        },
        overrideModelCall: async () => {
          return JSON.stringify({
            type: "result",
            urgency: "self_care", // Model attempted self-care
            headline: "Skin Presentation",
            suggests: "Appears to be a minor blemish.",
            actions: ["Wash gently"],
            warning_signs: ["Spreading redness"],
            confidence: 0.9,
          });
        },
      });

      expect(result.type).toBe("result");
      if (result.type === "result") {
        // Enforced hard cap elevates to see_doctor_soon!
        expect(result.urgency).toBe("see_doctor_soon");
        expect(result.flags).toContain("symptom_photo_hard_cap_elevated_to_see_doctor_soon");
      }
    });

    it("allows self_care only when user text explicitly describes mild, stable, healing symptoms", async () => {
      const result = await runConversationTurn({
        messages: [
          {
            role: "user",
            content: "Just a mild scratch from my cat 4 days ago, stable and not painful, already improving with no fever.",
          },
        ],
        imageBuffer: validJpeg,
        imageMimeType: "image/jpeg",
        overrideClassifierCall: async () => {
          return JSON.stringify({
            kind: "symptom_photo",
            legible: true,
            has_face_or_nudity: false,
            visual_description: "Superficial linear scratch with dry scab",
          });
        },
        overrideModelCall: async () => {
          return JSON.stringify({
            type: "result",
            urgency: "self_care",
            headline: "Superficial Scratch Care",
            suggests: "The visual appearance is consistent with a clean, resolving superficial scratch.",
            actions: ["Keep clean with mild soap and water"],
            warning_signs: ["Redness spreading outward", "Oozing pus or fever"],
            confidence: 0.95,
          });
        },
      });

      expect(result.type).toBe("result");
      if (result.type === "result") {
        expect(result.urgency).toBe("self_care");
      }
    });

    it("prioritizes emergency pre-filter over image classification if user describes acute red flags in text", async () => {
      const result = await runConversationTurn({
        messages: [
          {
            role: "user",
            content: "I have crushing chest pain radiating to my left arm, cold sweats and shortness of breath.",
          },
        ],
        imageBuffer: validJpeg,
        imageMimeType: "image/jpeg",
        // Even if classifier or model would say something else, emergency filter triggers instantly!
      });

      expect(result.type).toBe("emergency");
      expect(result.handled_by).toBe("Emergency Triage");
    });
  });
});
