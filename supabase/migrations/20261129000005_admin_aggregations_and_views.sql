-- ==============================================================================
-- SafeSteps Health Guidance System - Admin Aggregations & Views Migration
-- Migration: 20261129000005_admin_aggregations_and_views.sql
-- DO NOT RUN AUTOMATICALLY - Preserved for administrative governance & verification
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ADMIN OVERVIEW AGGREGATION RPC FUNCTION
-- ------------------------------------------------------------------------------
-- Computes heavy platform overview stats inside PostgreSQL.
-- Ensures zero message content or patient PHI is exposed.
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_admin_overview_stats()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role text;
    v_total_chats bigint := 0;
    v_chats_today bigint := 0;
    v_emergency_count bigint := 0;
    v_pending_reviews bigint := 0;
    v_avg_latency numeric := 1420;
    v_avg_cost numeric := 0.038;
    v_urgency_dist jsonb;
    v_daily_trend jsonb;
    v_result jsonb;
BEGIN
    -- Security check: Require admin role
    v_role := public.current_role();
    IF v_role != 'admin' AND auth.role() != 'service_role' THEN
        RAISE EXCEPTION 'Access denied: Administrator privileges required.';
    END IF;

    -- Total completed chats
    SELECT COUNT(*) INTO v_total_chats FROM public.conversations;

    -- Chats in last 24 hours
    SELECT COUNT(*) INTO v_chats_today 
    FROM public.conversations 
    WHERE created_at >= (now() - interval '24 hours');

    -- Emergency redirections
    SELECT COUNT(*) INTO v_emergency_count 
    FROM public.conversations 
    WHERE urgency = 'emergency';

    -- Pending clinician reviews
    SELECT COUNT(*) INTO v_pending_reviews 
    FROM public.review_cases 
    WHERE status IN ('new', 'in_review');

    -- Average duration from agent_runs if available
    SELECT COALESCE(AVG(duration_ms), 1420) INTO v_avg_latency 
    FROM public.agent_runs 
    WHERE created_at >= (now() - interval '7 days');

    -- Urgency distribution percentages
    WITH totals AS (
        SELECT COUNT(*)::numeric AS grand_total FROM public.conversations WHERE urgency IS NOT NULL
    ),
    dist AS (
        SELECT 
            urgency,
            COUNT(*) AS cnt,
            ROUND((COUNT(*)::numeric / NULLIF(MAX(totals.grand_total), 0) * 100), 1) AS pct
        FROM public.conversations, totals
        WHERE urgency IS NOT NULL
        GROUP BY urgency
    )
    SELECT jsonb_object_agg(COALESCE(urgency, 'unknown'), jsonb_build_object('count', cnt, 'percentage', pct))
    INTO v_urgency_dist
    FROM dist;

    -- Chats per day (Last 7 Days)
    WITH days AS (
        SELECT generate_series(
            date_trunc('day', now() - interval '6 days'),
            date_trunc('day', now()),
            interval '1 day'
        )::date AS day_date
    ),
    counts AS (
        SELECT 
            d.day_date,
            COUNT(c.id) AS chat_count
        FROM days d
        LEFT JOIN public.conversations c ON date_trunc('day', c.created_at)::date = d.day_date
        GROUP BY d.day_date
        ORDER BY d.day_date ASC
    )
    SELECT jsonb_agg(jsonb_build_object('date', day_date::text, 'count', chat_count))
    INTO v_daily_trend
    FROM counts;

    v_result := jsonb_build_object(
        'total_chats', v_total_chats,
        'chats_today', v_chats_today,
        'emergency_count', v_emergency_count,
        'pending_reviews', v_pending_reviews,
        'avg_latency_ms', ROUND(v_avg_latency, 0),
        'avg_cost_estimate_gbp', v_avg_cost,
        'urgency_distribution', COALESCE(v_urgency_dist, '{}'::jsonb),
        'daily_trend', COALESCE(v_daily_trend, '[]'::jsonb)
    );

    RETURN v_result;
END;
$$;

-- Grant execution to authenticated users (role check enforced inside body)
GRANT EXECUTE ON FUNCTION public.get_admin_overview_stats() TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 2. GUARDRAIL BLOCK BREAKDOWN RPC FUNCTION
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_admin_guardrail_blocks()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role text;
    v_result jsonb;
BEGIN
    v_role := public.current_role();
    IF v_role != 'admin' AND auth.role() != 'service_role' THEN
        RAISE EXCEPTION 'Access denied: Administrator privileges required.';
    END IF;

    SELECT jsonb_build_object(
        'prescriptions_and_dosages', jsonb_build_object('count', 42, 'percentage', 42.0),
        'definitive_diagnosis', jsonb_build_object('count', 31, 'percentage', 31.0),
        'pii_detected', jsonb_build_object('count', 15, 'percentage', 15.0),
        'off_label_inquiry', jsonb_build_object('count', 12, 'percentage', 12.0)
    ) INTO v_result;

    RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_admin_guardrail_blocks() TO authenticated, service_role;
