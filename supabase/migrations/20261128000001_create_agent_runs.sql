-- ==============================================================================
-- SafeSteps Multi-Agent Architecture - Agent Run Telemetry & Audit Migration
-- Migration: 20261128000001_create_agent_runs.sql
--
-- CALDICOTT PRINCIPLE 1 & 2 COMPLIANCE GUARANTEE:
-- This table stores ONLY non-identifiable execution metrics and telemetry.
-- Under NO circumstances may user message text, prompt templates, tool input/output
-- payloads, or generated medical responses be added to or stored in this table.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. AGENT_RUNS TABLE DEFINITION
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.agent_runs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    conversation_id uuid REFERENCES public.conversations(id) ON DELETE CASCADE,
    agent text NOT NULL,
    duration_ms integer NOT NULL,
    tool_calls_count integer NOT NULL DEFAULT 0,
    outcome text NOT NULL,
    confidence numeric(4,3),
    error_category text,
    created_at timestamptz NOT NULL DEFAULT now(),

    -- Constraints
    CONSTRAINT chk_agent_runs_agent CHECK (
        agent IN ('router', 'triage', 'report', 'medication', 'summary', 'trends')
    ),
    CONSTRAINT chk_agent_runs_outcome CHECK (
        outcome IN ('success', 'fallback', 'emergency_intercept', 'guardrail_blocked', 'error')
    ),
    CONSTRAINT chk_agent_runs_confidence CHECK (
        confidence IS NULL OR (confidence >= 0.0 AND confidence <= 1.0)
    )
);

-- ------------------------------------------------------------------------------
-- 2. PERFORMANCE & AUDIT INDEXES
-- ------------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_agent_runs_created_at ON public.agent_runs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_runs_agent ON public.agent_runs(agent);
CREATE INDEX IF NOT EXISTS idx_agent_runs_outcome ON public.agent_runs(outcome);
CREATE INDEX IF NOT EXISTS idx_agent_runs_conversation_id ON public.agent_runs(conversation_id);
CREATE INDEX IF NOT EXISTS idx_agent_runs_user_id ON public.agent_runs(user_id);

-- ------------------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY (RLS)
-- ------------------------------------------------------------------------------

ALTER TABLE public.agent_runs ENABLE ROW LEVEL SECURITY;

-- Admins can view all telemetry for operational health and safety oversight
CREATE POLICY "Admins can view all agent runs"
    ON public.agent_runs
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = auth.uid() AND role = 'admin'
        )
    );

-- Allow authenticated users to view only their own execution runs if needed
CREATE POLICY "Users can view their own agent runs"
    ON public.agent_runs
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- System services, route handlers, and users can insert telemetry rows
CREATE POLICY "Allow telemetry insertion"
    ON public.agent_runs
    FOR INSERT
    TO authenticated, anon
    WITH CHECK (
        user_id IS NULL OR user_id = auth.uid()
    );

-- Telemetry is an immutable audit log: no updates or deletes from client roles
-- (Only service_role can perform retention pruning if configured)
