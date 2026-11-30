-- =============================================================================
-- Migration: Health Trends & Vitals Telemetry Schema (SafeSteps Multi-Agent System)
-- Description: Creates health_readings table with strict owner-only RLS and indexes.
-- DO NOT RUN AUTOMATICALLY (As requested by user instruction)
-- INVARIANT: notes are strictly private to the user and must NEVER
--            be exported to audit logs or telemetry tables.
-- =============================================================================

-- 1. Create health_readings table
CREATE TABLE IF NOT EXISTS public.health_readings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    metric VARCHAR(20) NOT NULL CHECK (metric IN ('bp', 'glucose', 'weight', 'temperature', 'hba1c', 'haemoglobin')),
    value_primary NUMERIC NOT NULL,
    value_secondary NUMERIC, -- Diastolic for BP (nullable for other metrics)
    unit VARCHAR(20) NOT NULL, -- mmHg, mg/dL, kg, °F, °C, %, g/dL
    measured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    source VARCHAR(20) NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'report')),
    report_id UUID REFERENCES public.reports(id) ON DELETE SET NULL,
    notes VARCHAR(200), -- Free text entered by user (max 200 chars), strictly private
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Constraints
    CONSTRAINT chk_notes_len CHECK (notes IS NULL OR char_length(notes) <= 200),
    CONSTRAINT chk_primary_val_positive CHECK (value_primary > 0)
);

-- 2. Indexes for fast retrieval, range filtering, and chronological charting
CREATE INDEX IF NOT EXISTS idx_health_readings_user_metric_time 
    ON public.health_readings(user_id, metric, measured_at DESC);

CREATE INDEX IF NOT EXISTS idx_health_readings_report_id 
    ON public.health_readings(report_id) 
    WHERE report_id IS NOT NULL;

-- 3. Enable Row-Level Security (RLS) - Owner-only access
ALTER TABLE public.health_readings ENABLE ROW LEVEL SECURITY;

-- 4. RLS Policies for health_readings
DROP POLICY IF EXISTS "Users can view own health readings" ON public.health_readings;
CREATE POLICY "Users can view own health readings"
    ON public.health_readings FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own health readings" ON public.health_readings;
CREATE POLICY "Users can insert own health readings"
    ON public.health_readings FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own health readings" ON public.health_readings;
CREATE POLICY "Users can update own health readings"
    ON public.health_readings FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own health readings" ON public.health_readings;
CREATE POLICY "Users can delete own health readings"
    ON public.health_readings FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

-- 5. Service role bypass policy for backend agents
DROP POLICY IF EXISTS "Service role manages health readings" ON public.health_readings;
CREATE POLICY "Service role manages health readings"
    ON public.health_readings FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);
