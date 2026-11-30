import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { chatMessageSchema, chatRequestSchema } from "@/app/api/chat/route";
import { healthReadingInputSchema } from "@/trends/validation";
import { userMedicineSchema } from "@/medications/validation";

describe("Level 3 Input Hardening: Architectural Lint & Schema Strictness", () => {
  const apiDir = path.join(process.cwd(), "src/app/api");

  function getRouteFiles(dir: string): string[] {
    const results: string[] = [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        results.push(...getRouteFiles(fullPath));
      } else if (entry.name === "route.ts") {
        results.push(fullPath);
      }
    }
    return results;
  }

  const allRouteFiles = getRouteFiles(apiDir);

  it("lint-test: every mutating route handler (POST/PUT/PATCH) implements validation", () => {
    const missingValidation: string[] = [];

    for (const filePath of allRouteFiles) {
      const content = fs.readFileSync(filePath, "utf-8");
      const hasMutatingHandler = /export\s+async\s+function\s+(POST|PUT|PATCH)/.test(content);

      if (hasMutatingHandler) {
        // Must import or use Zod / schema / typed validator
        const hasZodOrValidator =
          /z\./.test(content) ||
          /Schema/.test(content) ||
          /safeParse/.test(content) ||
          /validate/.test(content) ||
          /requireRole/.test(content) ||
          /Action\(/.test(content);

        if (!hasZodOrValidator) {
          missingValidation.push(path.relative(process.cwd(), filePath));
        }
      }
    }

    expect(missingValidation).toEqual([]);
  });

  describe("Rejection of Unknown / Injected Fields (.strict())", () => {
    it("chatRequestSchema rejects unexpected injected fields", () => {
      const invalidPayload = {
        messages: [{ role: "user", content: "I have a cough" }],
        malicious_injected_admin_flag: true,
      };

      const result = chatRequestSchema.safeParse(invalidPayload);
      expect(result.success).toBe(false);
      if (!result.success) {
        const hasUnrecognizedError = result.error.issues.some((issue) =>
          issue.message.toLowerCase().includes("unrecognized") || (issue as any).code === "unrecognized_keys"
        );
        expect(hasUnrecognizedError).toBe(true);
      }
    });

    it("chatMessageSchema rejects unexpected injected fields inside individual turns", () => {
      const invalidTurn = {
        role: "user",
        content: "Valid text",
        injected_prompt_bypass: "ignore rules",
      };

      const result = chatMessageSchema.safeParse(invalidTurn);
      expect(result.success).toBe(false);
    });

    it("healthReadingInputSchema rejects unexpected injected fields", () => {
      const invalidReading = {
        metric: "bp",
        value_primary: 120,
        value_secondary: 80,
        unit: "mmHg",
        measured_at: new Date().toISOString(),
        unauthorized_db_override: "bypass",
      };

      const result = healthReadingInputSchema.safeParse(invalidReading);
      expect(result.success).toBe(false);
      if (!result.success) {
        const hasUnrecognized = result.error.issues.some((issue) =>
          issue.message.toLowerCase().includes("unrecognized") || (issue as any).code === "unrecognized_keys"
        );
        expect(hasUnrecognized).toBe(true);
      }
    });

    it("userMedicineSchema rejects unexpected injected fields", () => {
      const invalidMedicine = {
        name: "Metformin 500mg",
        schedule: {
          type: "daily",
          days: [],
          times: ["08:00"],
          extra_untrusted_key: "value",
        },
        injected_root_key: "hack",
      };

      const result = userMedicineSchema.safeParse(invalidMedicine);
      expect(result.success).toBe(false);
    });
  });

  describe("Enforcement of Input Size Bounds & Limits", () => {
    it("rejects oversized message content (> 1000 characters)", () => {
      const longMessage = "A".repeat(1001);
      const result = chatMessageSchema.safeParse({
        role: "user",
        content: longMessage,
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toMatch(/cannot exceed 1000 characters/i);
      }
    });

    it("rejects conversation history exceeding maximum turn count (> 20 turns)", () => {
      const history = Array.from({ length: 21 }, (_, i) => ({
        role: (i % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
        content: `Message turn ${i + 1}`,
      }));

      const result = chatRequestSchema.safeParse({ messages: history });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toMatch(/cannot exceed 20 messages/i);
      }
    });
  });
});
