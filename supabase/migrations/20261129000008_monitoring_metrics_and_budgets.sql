-- ==============================================================================
-- SafeSteps Monitoring, Metrics & Cost Controls Migration
-- Migration: 20261129000008_monitoring_metrics_and_budgets.sql
-- ==============================================================================

-- 1. EXTEND AGENT_RUNS TABLE WITH TOKENS, RETRIEVAL TIMING, AND MODEL NAME
ALTER TABLE public.agent_runs ADD COLUMN IF NOT EXISTS input_tokens integer;
ALTER TABLE public.agent_runs ADD COLUMN IF NOT EXISTS output_tokens integer;
ALTER TABLE public.agent_runs ADD COLUMN IF NOT EXISTS retrieval_ms integer;
ALTER TABLE public.agent_runs ADD COLUMN IF NOT EXISTS model_name text;

-- 2. CREATE DAILY PER-USER TOKEN BUDGET TABLE
CREATE TABLE IF NOT EXISTS public.user_daily_token_usage (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
    usage_date date NOT NULL DEFAULT current_date,
    total_tokens integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_user_daily_token_usage UNIQUE (user_id, usage_date)
);

CREATE INDEX IF NOT EXISTS idx_user_daily_tokens ON public.user_daily_token_usage(user_id, usage_date);

-- Enable RLS on user_daily_token_usage
ALTER TABLE public.user_daily_token_usage ENABLE ROW LEVEL SECURITY;

-- Normal users can view only their own usage
CREATE POLICY "Users can view own daily token usage"
ON public.user_daily_token_usage
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- Admins and Service Role have full access
CREATE POLICY "Admins have full access to daily token usage"
ON public.user_daily_token_usage
FOR ALL
TO authenticated
USING (public.current_role() = 'admin')
WITH CHECK (public.current_role() = 'admin');

-- 3. ATOMIC TOKEN BUDGET CHECK & INCREMENT RPC FUNCTION
CREATE OR REPLACE FUNCTION public.check_and_record_token_usage(
    p_user_id uuid,
    p_tokens_to_add integer,
    p_daily_limit integer DEFAULT 50000
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_today date := current_date;
    v_current_total integer := 0;
    v_allowed boolean;
BEGIN
    -- Fetch or initialize today's record
    INSERT INTO public.user_daily_token_usage (user_id, usage_date, total_tokens, updated_at)
    VALUES (p_user_id, v_today, 0, now())
    ON CONFLICT (user_id, usage_date) DO NOTHING;

    SELECT total_tokens INTO v_current_total
    FROM public.user_daily_token_usage
    WHERE user_id = p_user_id AND usage_date = v_today;

    -- Check if current usage exceeds limit
    IF v_current_total >= p_daily_limit THEN
        RETURN jsonb_build_object(
            'allowed', false,
            'current_usage', v_current_total,
            'daily_limit', p_daily_limit
        );
    END IF;

    -- Record and increment
    IF p_tokens_to_add > 0 THEN
        UPDATE public.user_daily_token_usage
        SET total_tokens = total_tokens + p_tokens_to_add,
            updated_at = now()
        WHERE user_id = p_user_id AND usage_date = v_today
        RETURNING total_tokens INTO v_current_total;
    END IF;

    RETURN jsonb_build_object(
        'allowed', true,
        'current_usage', v_current_total,
        'daily_limit', p_daily_limit
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_and_record_token_usage(uuid, integer, integer) TO authenticated, service_role;
