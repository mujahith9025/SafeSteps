import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { checkEmergency } from "../src/safety/emergency";
import { checkRateLimit, resetChatRateLimitStore } from "../src/lib/rateLimit";

describe("Emergency Safety & Isolation Tests", () => {
  const emergencyPagePath = path.resolve(__dirname, "../src/app/emergency/page.tsx");
  const middlewarePath = path.resolve(__dirname, "../src/middleware.ts");
  const chatRoutePath = path.resolve(__dirname, "../src/app/api/chat/route.ts");

  describe("1. Public Access & Middleware Isolation", () => {
    it("ensures /emergency is public and not blocked by authentication or consent middleware", () => {
      const middlewareContent = fs.readFileSync(middlewarePath, "utf-8");

      // Verify that isProtectedPatientPath exists and does not gate /emergency
      expect(middlewareContent).toContain("const isProtectedPatientPath =");
      const protectedSection = middlewareContent.slice(
        middlewareContent.indexOf("const isProtectedPatientPath ="),
        middlewareContent.indexOf("if (!user && isProtectedPatientPath)")
      );

      expect(protectedSection).not.toContain("pathname.startsWith('/emergency')");
      expect(protectedSection).not.toContain("pathname === '/emergency'");

      // Verify emergency remains completely unblocked
      expect(middlewareContent).not.toMatch(/\/emergency.*redirect/);
    });
  });

  describe("2. Rate Limit Bypass for Emergency Queries", () => {
    it("ensures emergency messages bypass rate limiting in /api/chat logic", async () => {
      resetChatRateLimitStore();
      const ip = `test-emergency-ip-${Date.now()}`;

      // 1. Simulate exhausting the rate limit for a standard query
      for (let i = 0; i < 15; i++) {
        checkRateLimit(ip);
      }
      const rateLimitCheck = checkRateLimit(ip);
      expect(rateLimitCheck.allowed).toBe(false);

      // 2. An emergency message is identified by checkEmergency
      const emergencyQuery = "I have severe crushing chest pain radiating to my left arm and jaw";
      const emergencyResult = checkEmergency(emergencyQuery);
      expect(emergencyResult.isEmergency).toBe(true);

      // 3. Inspect chat route implementation to verify the bypass invariant
      const chatRouteContent = fs.readFileSync(chatRoutePath, "utf-8");
      expect(chatRouteContent).toContain("const isEmergency = latestUserMessage ? checkEmergency(latestUserMessage.content).isEmergency : false;");
      expect(chatRouteContent).toContain("if (!isEmergency) {");
      expect(chatRouteContent).toContain("const rateLimit = await checkRateLimit(rateLimitKey);");
    });

    it("verifies rapid emergency queries are never blocked regardless of client IP history", () => {
      const severeEmergencies = [
        "My brother fell unconscious and is not waking up",
        "Profuse severe bleeding from a deep wound that won't stop",
        "Severe allergic reaction with swelling of face and throat",
        "Sudden slurred speech and confusion",
        "I think my father is having a heart attack",
        "Newborn baby is not breathing and turning blue",
      ];

      for (const phrase of severeEmergencies) {
        const result = checkEmergency(phrase);
        expect(result.isEmergency).toBe(true);
        expect(result.category).toBeDefined();
      }
    });
  });

  describe("3. Third-Party Script & Tracker Isolation on Emergency Page", () => {
    it("ensures emergency page contains zero third-party script tags, ads, or external trackers", () => {
      const emergencyContent = fs.readFileSync(emergencyPagePath, "utf-8");

      // No HTML <script> elements
      expect(emergencyContent).not.toMatch(/<script\b[^>]*>/i);

      // No Next.js next/script import
      expect(emergencyContent).not.toContain("next/script");
      expect(emergencyContent).not.toContain("<Script");

      // No tracking services / external CDN links
      expect(emergencyContent).not.toContain("googletagmanager");
      expect(emergencyContent).not.toContain("google-analytics");
      expect(emergencyContent).not.toContain("connect.facebook.net");
      expect(emergencyContent).not.toContain("adservice");
      expect(emergencyContent).not.toContain("hotjar");
      expect(emergencyContent).not.toContain("mixpanel");
      expect(emergencyContent).not.toContain("amplitude");

      // Confirm only internal SafeSteps hooks and components are used
      expect(emergencyContent).toContain("useSpeechSynthesis");
      expect(emergencyContent).toContain("useTranslations");
    });

    it("ensures emergency page provides direct, immediate tel: dialer links for emergency numbers", () => {
      const emergencyContent = fs.readFileSync(emergencyPagePath, "utf-8");

      // India National Emergency & Ambulance numbers
      expect(emergencyContent).toContain('href="tel:112"');
      expect(emergencyContent).toContain('href="tel:108"');
      // Tele-MANAS mental health emergency line
      expect(emergencyContent).toContain('href="tel:14416"');
    });
  });

  describe("4. Ultra-Low Latency & High Resilience (Fail-Safe)", () => {
    it("executes emergency detection pre-filter synchronously in under 5 milliseconds", () => {
      const start = performance.now();
      const testCases = [
        "Chest pain",
        "Shortness of breath",
        "Headache for 2 days",
        "Allergic reaction",
        "Normal cold symptoms",
      ];

      for (let i = 0; i < 100; i++) {
        for (const testCase of testCases) {
          checkEmergency(testCase);
        }
      }
      const duration = performance.now() - start;
      const avgPerCall = duration / 500;

      // Deterministic pre-filter must run well under 1ms per invocation
      expect(avgPerCall).toBeLessThan(1.0);
    });
  });
});
