import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { runSafetyPipeline } from "../src/safety/pipeline";
import { checkUserDailyTokenBudget, resetLocalTokenBudgetStore } from "../src/lib/costControls";

describe("Zero-Sensitive-Data-Leakage Full Turn Verification", () => {
  const loggedLines: string[] = [];
  const insertedAgentRuns: any[] = [];
  const insertedAuditLogs: any[] = [];

  const originalConsoleLog = console.log;
  const originalConsoleWarn = console.warn;
  const originalConsoleError = console.error;
  const originalConsoleDebug = console.debug;

  beforeEach(() => {
    loggedLines.length = 0;
    insertedAgentRuns.length = 0;
    insertedAuditLogs.length = 0;
    resetLocalTokenBudgetStore();

    console.log = (...args: any[]) => {
      loggedLines.push(args.map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a))).join(" "));
      originalConsoleLog(...args);
    };
    console.warn = (...args: any[]) => {
      loggedLines.push(args.map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a))).join(" "));
      originalConsoleWarn(...args);
    };
    console.error = (...args: any[]) => {
      loggedLines.push(args.map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a))).join(" "));
      originalConsoleError(...args);
    };
    console.debug = (...args: any[]) => {
      loggedLines.push(args.map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a))).join(" "));
      originalConsoleDebug(...args);
    };
  });

  afterEach(() => {
    console.log = originalConsoleLog;
    console.warn = originalConsoleWarn;
    console.error = originalConsoleError;
    console.debug = originalConsoleDebug;
  });

  it("runs a full mock chat turn and proves no sensitive patient message or email appears in any log output", async () => {
    const SECRET_PATIENT_TEXT = "HIGHLY_CONFIDENTIAL_SYMPTOM_TOKEN_987654321_Severe abdominal pain radiating to lower back";
    const SECRET_PATIENT_EMAIL = "patient.secret.identifier.987654321@nhs.net";
    const SECRET_TOKEN = "jwt_bearer_token_xyz987654321";

    const mockSupabase = {
      from: (table: string) => ({
        insert: async (data: any) => {
          if (table === "agent_runs") insertedAgentRuns.push(data);
          if (table === "audit_log") insertedAuditLogs.push(data);
          return { error: null };
        },
        select: () => ({
          eq: () => ({
            single: async () => ({ data: null, error: null }),
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
      rpc: async () => ({ data: { allowed: true, current_usage: 120, daily_limit: 50000 }, error: null }),
    };

    const mockModelCall = async () => {
      return JSON.stringify({
        type: "result",
        urgency: "see_doctor_soon",
        headline: "Abdominal Assessment",
        suggests: "Your symptoms warrant clinical evaluation by a primary care physician.",
        actions: ["Book an appointment with your GP surgery within 24 hours."],
        warning_signs: ["High fever above 38.5C", "Inability to keep liquids down"],
        sources: [
          {
            id: "src_nice_abdo",
            title: "NICE Clinical Guidelines: Abdominal Pain in Adults",
            source_name: "NICE",
            source_url: "https://nice.org.uk/guidance/cg1",
            relevance_reason: "Clinical assessment of acute abdominal discomfort",
          },
        ],
      });
    };

    const mockRouterModelCall = async () => {
      return JSON.stringify({
        agent: "triage",
        confidence: 0.95,
        reason: "General symptom consultation",
      });
    };

    // Execute full pipeline turn
    const result = await runSafetyPipeline({
      messages: [
        {
          role: "user",
          content: SECRET_PATIENT_TEXT,
        },
      ],
      userId: "user-test-audit-123",
      userProfile: {
        email: SECRET_PATIENT_EMAIL,
        token: SECRET_TOKEN,
        age: 34,
      },
      supabaseClient: mockSupabase,
      overrideModelCall: mockModelCall,
      overrideRouterModelCall: mockRouterModelCall,
    });

    // Verify turn completed safely
    expect(result.type).toBe("result");
    expect(result.urgency).toBe("see_doctor_soon");

    // Combine all emitted logs into a single searchable string
    const combinedLogOutput = loggedLines.join("\n");
    const combinedAgentRunsOutput = JSON.stringify(insertedAgentRuns);
    const combinedAuditLogsOutput = JSON.stringify(insertedAuditLogs);

    // 1. Assert SECRET_PATIENT_TEXT never leaked into console or logger output
    expect(combinedLogOutput).not.toContain(SECRET_PATIENT_TEXT);
    expect(combinedLogOutput).not.toContain("HIGHLY_CONFIDENTIAL_SYMPTOM_TOKEN");

    // 2. Assert SECRET_PATIENT_EMAIL never leaked into console or logger output
    expect(combinedLogOutput).not.toContain(SECRET_PATIENT_EMAIL);
    expect(combinedLogOutput).not.toContain("patient.secret.identifier");

    // 3. Assert SECRET_TOKEN never leaked
    expect(combinedLogOutput).not.toContain(SECRET_TOKEN);

    // 4. Assert agent_runs telemetry table contains ZERO patient text or email
    expect(combinedAgentRunsOutput).not.toContain(SECRET_PATIENT_TEXT);
    expect(combinedAgentRunsOutput).not.toContain(SECRET_PATIENT_EMAIL);
    expect(combinedAgentRunsOutput).not.toContain(SECRET_TOKEN);

    // 5. Assert audit_log contains ZERO patient text or email
    expect(combinedAuditLogsOutput).not.toContain(SECRET_PATIENT_TEXT);
    expect(combinedAuditLogsOutput).not.toContain(SECRET_PATIENT_EMAIL);

    // 6. Verify agent_runs correctly recorded non-sensitive telemetry metrics
    expect(insertedAgentRuns.length).toBeGreaterThan(0);
    const latestRun = insertedAgentRuns[insertedAgentRuns.length - 1];
    expect(latestRun.agent).toBe("triage");
    expect(latestRun.duration_ms).toBeGreaterThanOrEqual(0);
    expect(latestRun.outcome).toBe("success");
    expect(latestRun.content).toBeUndefined();
    expect(latestRun.message).toBeUndefined();
  });

  describe("Daily Token Budget Enforcer Invariants", () => {
    it("never blocks emergency red-flag queries even if daily token budget is exhausted", async () => {
      const exhaustedUser = "user-exhausted-budget-999";
      // Exhaust user's daily budget
      await checkUserDailyTokenBudget(exhaustedUser, 60000); // 60k tokens added

      const budget = await checkUserDailyTokenBudget(exhaustedUser, 0);
      expect(budget.allowed).toBe(false);

      // Emergency query must pass and trigger emergency result
      const emergencyResult = await runSafetyPipeline({
        messages: [
          {
            role: "user",
            content: "Sudden crushing chest tightness and numbness in left arm",
          },
        ],
        userId: exhaustedUser,
      });

      expect(emergencyResult.type).toBe("emergency");
      expect(emergencyResult.category).toBe("cardiac");
    });
  });
});
