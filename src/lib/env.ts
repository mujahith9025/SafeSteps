/**
 * SafeSteps Environment Variable Validation (Level 3 Hardened)
 *
 * Directives:
 * 1. Validates all required environment variables at boot / access.
 * 2. Strictly distinguishes server-only secrets from client-exposed `NEXT_PUBLIC_*` configs.
 * 3. Never prints secret values to logs, standard out, or browser consoles on validation failure.
 */

import { z } from "zod";

const serverEnvSchema = z.object({
  GEMINI_API_KEY: z.string().min(1, "GEMINI_API_KEY is required for clinical guidance model execution."),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1, "SUPABASE_SERVICE_ROLE_KEY is required for serverless administrative database access."),
  GEMINI_MODEL: z.string().optional().default("gemini-2.5-flash"),
  GROQ_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().optional(),
  CRON_SECRET: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
  AI_ENABLED: z.string().optional().default("true"),
  GEMINI_FAST_MODEL: z.string().optional().default("gemini-2.5-flash"),
  GEMINI_REASONING_MODEL: z.string().optional().default("gemini-2.5-flash"),
  DAILY_USER_TOKEN_LIMIT: z.string().optional().default("50000"),
  NODE_ENV: z.enum(["development", "test", "production"]).optional().default("development"),
});

const clientEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url("NEXT_PUBLIC_SUPABASE_URL must be a valid Supabase project URL."),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1, "NEXT_PUBLIC_SUPABASE_ANON_KEY is required for client authentication."),
  NEXT_PUBLIC_SENTRY_DSN: z.string().optional(),
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().optional(),
  NEXT_PUBLIC_CSP_MODE: z.enum(["report_only", "enforced"]).optional().default("report_only"),
});

export interface EnvValidationResult {
  isValid: boolean;
  missingServerVars: string[];
  missingClientVars: string[];
}

/**
 * Validates process.env without printing any sensitive secret values.
 */
export function validateEnv(): EnvValidationResult {
  const missingServer: string[] = [];
  const missingClient: string[] = [];

  const serverResult = serverEnvSchema.safeParse(process.env);
  if (!serverResult.success) {
    for (const issue of serverResult.error.issues) {
      const varName = issue.path.join(".");
      missingServer.push(varName);
    }
  }

  const clientResult = clientEnvSchema.safeParse(process.env);
  if (!clientResult.success) {
    for (const issue of clientResult.error.issues) {
      const varName = issue.path.join(".");
      missingClient.push(varName);
    }
  }

  const isValid = missingServer.length === 0 && missingClient.length === 0;

  if (!isValid && process.env.NODE_ENV !== "test") {
    const errorDetails: string[] = [];
    if (missingServer.length > 0) {
      errorDetails.push(`Missing or invalid server secrets: [${missingServer.join(", ")}]`);
    }
    if (missingClient.length > 0) {
      errorDetails.push(`Missing or invalid public configs: [${missingClient.join(", ")}]`);
    }
    console.error(`[SafeSteps Config Error] Environment validation failed. ${errorDetails.join(" | ")}. (Values withheld for security).`);
  }

  return {
    isValid,
    missingServerVars: missingServer,
    missingClientVars: missingClient,
  };
}

/**
 * Validated server configuration helper.
 */
export function getServerEnv() {
  const result = serverEnvSchema.safeParse(process.env);
  if (!result.success) {
    const names = result.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Server environment configuration invalid: missing [${names}]. Values withheld for security.`);
  }
  return result.data;
}

/**
 * Validated client configuration helper.
 */
export function getClientEnv() {
  const result = clientEnvSchema.safeParse(process.env);
  if (!result.success) {
    const names = result.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Public client configuration invalid: missing [${names}].`);
  }
  return result.data;
}
