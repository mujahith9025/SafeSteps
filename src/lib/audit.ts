/**
 * SafeSteps Audit Logging & Retention Module (Level 3 Hardened)
 *
 * Compliance & Governance Directives:
 * 1. Strict Privacy & PHI Boundary:
 *    - Records metadata only (action, entity, actor role, outcome).
 *    - STRICTLY PROHIBITED from logging patient message content, clinical symptoms,
 *      lab readings, or plaintext credentials/emails.
 * 2. Failed Login Anonymization:
 *    - Failed login attempts are logged as action: 'failed_login', entity: 'auth',
 *      actor_role: 'anonymous', outcome: 'failure' WITHOUT capturing the attempted email.
 * 3. 12-Month Retention Policy:
 *    - All audit rows are retained for exactly 12 months for compliance (DPDP, ISO 27001),
 *      after which they are purged via purgeOldAuditEntries().
 */

import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";

export type AuditAction =
  | "login"
  | "logout"
  | "failed_login"
  | "password_change"
  | "role_change"
  | "consent_change"
  | "data_export"
  | "account_deletion"
  | "admin_kb_changes"
  | "review_action"
  | "medication_settings_change"
  | "checkin_settings_change";

export type AuditEntity =
  | "auth"
  | "profile"
  | "user_roles"
  | "consent"
  | "export"
  | "user_archive"
  | "account"
  | "knowledge_base"
  | "review_case"
  | "medications"
  | "checkins";

export type ActorRole = "user" | "clinician" | "admin" | "system" | "anonymous";
export type AuditOutcome = "success" | "failure";

export interface CreateAuditEntryInput {
  action: AuditAction;
  entity: AuditEntity;
  actorRole?: ActorRole;
  outcome?: AuditOutcome;
  userId?: string | null;
}

export interface AuditLogRecord {
  id: string;
  action: string;
  entity: string;
  actor_role?: string;
  outcome?: string;
  user_id: string | null;
  created_at: string;
}

let cachedAdminClient: any = null;
function getAuditAdminClient() {
  if (cachedAdminClient) return cachedAdminClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  cachedAdminClient = createSupabaseAdminClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cachedAdminClient;
}

/**
 * Creates an immutable audit log entry.
 * Guarantees zero sensitive content or email logging.
 */
export async function logAuditEntry(input: CreateAuditEntryInput): Promise<boolean> {
  try {
    const supabase = getAuditAdminClient();
    if (!supabase) {
      console.warn("[SafeSteps Audit] Supabase admin client unconfigured; audit record skipped.");
      return false;
    }

    const payload: Record<string, any> = {
      action: input.action,
      entity: input.entity,
      user_id: input.userId || null,
      actor_role: input.actorRole || "user",
      outcome: input.outcome || "success",
    };

    const { error } = await supabase.from("audit_log").insert(payload);
    if (error) {
      // In case actor_role/outcome columns are not yet in local schema cache, fall back gracefully
      if (error.message?.includes("column") || error.code === "PGRST204") {
        await supabase.from("audit_log").insert({
          action: `${input.action}:${input.outcome || "success"}`,
          entity: input.entity,
          user_id: input.userId || null,
        });
      } else {
        console.error("[SafeSteps Audit] Failed to insert audit log entry:", error.message);
        return false;
      }
    }

    return true;
  } catch (err) {
    console.error("[SafeSteps Audit] Unexpected audit logging failure:", err);
    return false;
  }
}

/**
 * Retention Policy & Purge Function:
 * Deletes audit log entries older than the retention threshold (default: 12 months).
 * Can be invoked via scheduled cron or admin maintenance endpoint.
 */
export async function purgeOldAuditEntries(retentionMonths: number = 12): Promise<{
  success: boolean;
  purgedCount?: number;
  error?: string;
}> {
  try {
    const supabase = getAuditAdminClient();
    if (!supabase) {
      return { success: false, error: "Database client unconfigured" };
    }

    // Try calling PostgreSQL RPC purge_old_audit_log
    const { data: rpcCount, error: rpcError } = await supabase.rpc("purge_old_audit_log", {
      p_retention_months: retentionMonths,
    });

    if (!rpcError && typeof rpcCount === "number") {
      return { success: true, purgedCount: rpcCount };
    }

    // Fallback direct delete query
    const cutoffDate = new Date();
    cutoffDate.setMonth(cutoffDate.getMonth() - retentionMonths);

    const { error: deleteError, count } = await supabase
      .from("audit_log")
      .delete({ count: "exact" })
      .lt("created_at", cutoffDate.toISOString());

    if (deleteError) {
      return { success: false, error: deleteError.message };
    }

    return { success: true, purgedCount: count || 0 };
  } catch (err: any) {
    return { success: false, error: err?.message || "Purge execution failed" };
  }
}
