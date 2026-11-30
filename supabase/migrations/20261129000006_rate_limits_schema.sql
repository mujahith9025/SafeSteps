-- ==============================================================================
-- SafeSteps Health Guidance System - Level 3 Shared Rate Limiting Schema
-- Migration: 20261129000006_rate_limits_schema.sql
-- ==============================================================================

-- 1. CREATE RATE_LIMITS TABLE
-- Stores request counts per rate limit key (e.g. 'chat:usr_123', 'auth:192.168.1.1').
CREATE TABLE IF NOT EXISTS public.rate_limits (
    key text PRIMARY KEY,
    count int NOT NULL DEFAULT 1,
    reset_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- Index on reset_at for fast cleanup of stale entries
CREATE INDEX IF NOT EXISTS idx_rate_limits_reset_at ON public.rate_limits (reset_at);

-- RLS: Only service_role can read/write to rate_limits
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access on rate_limits" ON public.rate_limits;
CREATE POLICY "Service role full access on rate_limits"
    ON public.rate_limits
    FOR ALL
    USING (auth.role() = 'service_role')
    WITH CHECK (auth.role() = 'service_role');

-- 2. ATOMIC RATE LIMIT CHECK & UPSERT FUNCTION
-- Atomically increments or resets count in a single PostgreSQL statement.
-- Returns: jsonb { "allowed": boolean, "remaining": int, "resetTime": bigint }
CREATE OR REPLACE FUNCTION public.check_rate_limit(
    p_key text,
    p_max_requests int,
    p_window_seconds int
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_now timestamptz := clock_timestamp();
    v_window interval := (p_window_seconds || ' seconds')::interval;
    v_count int;
    v_reset_at timestamptz;
    v_allowed boolean;
    v_remaining int;
BEGIN
    INSERT INTO public.rate_limits (key, count, reset_at, updated_at)
    VALUES (p_key, 1, v_now + v_window, v_now)
    ON CONFLICT (key) DO UPDATE
    SET 
        count = CASE 
            WHEN rate_limits.reset_at <= v_now THEN 1 
            ELSE rate_limits.count + 1 
        END,
        reset_at = CASE 
            WHEN rate_limits.reset_at <= v_now THEN v_now + v_window 
            ELSE rate_limits.reset_at 
        END,
        updated_at = v_now
    RETURNING count, reset_at INTO v_count, v_reset_at;

    IF v_count > p_max_requests THEN
        v_allowed := false;
        v_remaining := 0;
    ELSE
        v_allowed := true;
        v_remaining := p_max_requests - v_count;
    END IF;

    RETURN jsonb_build_object(
        'allowed', v_allowed,
        'remaining', v_remaining,
        'resetTime', ROUND(EXTRACT(EPOCH FROM v_reset_at) * 1000)
    );
END;
$$;
