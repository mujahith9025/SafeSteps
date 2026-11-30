import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isAiEnabled } from "@/lib/costControls";

export const dynamic = "force-dynamic";

/**
 * Health check endpoint (GET /api/health)
 *
 * Dual-Mode Operation:
 * 1. Public Probe: Fast, unauthenticated 200 OK for load balancers & uptime monitors.
 * 2. Admin Variant (triggered by ?variant=admin or admin auth session):
 *    Returns verified system health, last cron job runs, and 24h error telemetry.
 */
export async function GET(req: NextRequest) {
  const isVariantRequested =
    req.nextUrl.searchParams.get("variant") === "admin" ||
    req.nextUrl.searchParams.get("admin") === "true";

  // If public check, return fast OK
  if (!isVariantRequested) {
    return NextResponse.json(
      {
        status: "ok",
        timestamp: new Date().toISOString(),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  }

  // Admin Variant: Validate administrator credentials
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized. Admin privileges required for health diagnostic variant." },
        { status: 401 }
      );
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.role !== "admin") {
      return NextResponse.json(
        { error: "Forbidden. Only administrators may access diagnostic telemetry." },
        { status: 403 }
      );
    }

    // 1. Database connectivity and latency probe
    const dbStart = Date.now();
    const { error: dbErr } = await supabase.from("profiles").select("id").limit(1);
    const dbLatencyMs = Date.now() - dbStart;
    const dbStatus = dbErr ? "offline" : dbLatencyMs > 1500 ? "degraded" : "healthy";

    // 2. Fetch last cron runs from audit_log
    const { data: cronLogs } = await supabase
      .from("audit_log")
      .select("action, created_at, outcome")
      .in("action", ["cron_checkins", "cron_reminders", "purge_old_audit_log"])
      .order("created_at", { ascending: false })
      .limit(10);

    const cronRuns = [
      {
        name: "reminders_cron",
        schedule: "Every 15 minutes",
        lastRunTime: cronLogs?.find((l) => l.action === "cron_reminders")?.created_at || "Never recorded",
        status: cronLogs?.find((l) => l.action === "cron_reminders")?.outcome || "unknown",
      },
      {
        name: "checkins_cron",
        schedule: "Hourly",
        lastRunTime: cronLogs?.find((l) => l.action === "cron_checkins")?.created_at || "Never recorded",
        status: cronLogs?.find((l) => l.action === "cron_checkins")?.outcome || "unknown",
      },
    ];

    // 3. Count 24-hour error telemetry from agent_runs
    const past24hIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count: agentErrorCount } = await supabase
      .from("agent_runs")
      .select("*", { count: "exact", head: true })
      .in("outcome", ["error", "fallback"])
      .gte("created_at", past24hIso);

    const { count: guardrailBlocksCount } = await supabase
      .from("agent_runs")
      .select("*", { count: "exact", head: true })
      .eq("outcome", "guardrail_blocked")
      .gte("created_at", past24hIso);

    const { count: failedLoginCount } = await supabase
      .from("audit_log")
      .select("*", { count: "exact", head: true })
      .eq("action", "failed_login")
      .gte("created_at", past24hIso);

    return NextResponse.json(
      {
        status: "ok",
        variant: "admin",
        timestamp: new Date().toISOString(),
        services: {
          database: {
            status: dbStatus,
            latency_ms: dbLatencyMs,
          },
          ai: {
            status: isAiEnabled() ? "healthy" : "kill_switch_active",
            kill_switch_engaged: !isAiEnabled(),
          },
        },
        cronRuns,
        errorCounts24h: {
          agentErrors: agentErrorCount ?? 0,
          guardrailBlocks: guardrailBlocksCount ?? 0,
          failedLogins: failedLoginCount ?? 0,
          total24hErrors: (agentErrorCount ?? 0) + (guardrailBlocksCount ?? 0) + (failedLoginCount ?? 0),
        },
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (err: any) {
    return NextResponse.json(
      {
        status: "error",
        error: err.message || "Failed to compile admin health report",
      },
      { status: 500 }
    );
  }
}
