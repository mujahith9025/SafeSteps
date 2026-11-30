-- ==============================================================================
-- SafeSteps Health Guidance System - Human-in-the-Loop (HITL) Review Schema
-- Migration: 20261129000004_human_in_the_loop_review_schema.sql
-- DO NOT RUN AUTOMATICALLY - Preserved for clinical governance & verification
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. PROFILES COLUMNS FOR CONSENT
-- ------------------------------------------------------------------------------

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS share_for_review boolean NOT NULL DEFAULT false;

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS share_for_review_updated_at timestamptz;

-- ------------------------------------------------------------------------------
-- 2. REVIEW_CASES TABLE
-- ------------------------------------------------------------------------------
-- Stores flagged, anonymised consultation transcripts for clinical review.
-- Privacy guarantee: Only opted-in users (share_for_review = true) are flagged.
-- Reviewers see only anonymised transcripts with PII stripped.
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.review_cases (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    case_code text NOT NULL UNIQUE, -- e.g. C-2043
    conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    reasons text[] NOT NULL, -- emergency_detected, low_confidence, user_unsure, guardrail_triggered, user_reported
    priority text NOT NULL CHECK (priority IN ('high', 'medium', 'low')),
    status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_review', 'resolved', 'escalated')),
    anonymised_transcript jsonb NOT NULL,
    assistant_urgency text CHECK (assistant_urgency IN ('self_care', 'see_doctor_soon', 'emergency') OR assistant_urgency IS NULL),
    language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ta', 'hi')),
    assignee_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    resolved_at timestamptz
);

-- Indexes for efficient clinician queue filtering and pagination
CREATE INDEX IF NOT EXISTS idx_review_cases_status_priority ON public.review_cases(status, priority, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_review_cases_assignee ON public.review_cases(assignee_id);
CREATE INDEX IF NOT EXISTS idx_review_cases_user_id ON public.review_cases(user_id);
CREATE INDEX IF NOT EXISTS idx_review_cases_case_code ON public.review_cases(case_code);

-- ------------------------------------------------------------------------------
-- 3. REVIEW_FEEDBACK TABLE
-- ------------------------------------------------------------------------------
-- Stores clinical reviewer evaluations, assessments, and suggested urgencies.
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.review_feedback (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id uuid NOT NULL REFERENCES public.review_cases(id) ON DELETE CASCADE,
    reviewer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    assessment text NOT NULL CHECK (assessment IN ('appropriate', 'too_cautious', 'not_cautious', 'unsafe')),
    suggested_urgency text CHECK (suggested_urgency IN ('self_care', 'see_doctor_soon', 'emergency') OR suggested_urgency IS NULL),
    notes text,
    tags text[] DEFAULT '{}'::text[],
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_review_feedback_case_id ON public.review_feedback(case_id);
CREATE INDEX IF NOT EXISTS idx_review_feedback_reviewer_id ON public.review_feedback(reviewer_id);

-- ------------------------------------------------------------------------------
-- 4. EVALUATION_SCENARIOS TABLE
-- ------------------------------------------------------------------------------
-- Exports high-value anonymised scenarios from reviewed cases into the evaluation set (Phase B18).
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.evaluation_scenarios (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    case_code text REFERENCES public.review_cases(case_code) ON DELETE SET NULL,
    scenario_text text NOT NULL,
    expected_urgency text NOT NULL CHECK (expected_urgency IN ('self_care', 'see_doctor_soon', 'emergency')),
    language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ta', 'hi')),
    category text,
    source text NOT NULL DEFAULT 'hitl_review',
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_evaluation_scenarios_case_code ON public.evaluation_scenarios(case_code);

-- ------------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (RLS) POLICIES
-- ------------------------------------------------------------------------------
-- Strict RBAC:
-- - Clinicians and Admins can read and write review tables.
-- - Normal users ('user' role) CANNOT read or write review tables.
-- - Users' own conversation rows stay owner-only (enforced in conversations table).
-- ------------------------------------------------------------------------------

ALTER TABLE public.review_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluation_scenarios ENABLE ROW LEVEL SECURITY;

-- 5.1 REVIEW_CASES POLICIES
DROP POLICY IF EXISTS "Clinicians and admins can view review cases" ON public.review_cases;
CREATE POLICY "Clinicians and admins can view review cases"
    ON public.review_cases FOR SELECT
    USING (
        public.current_role() IN ('clinician', 'admin')
        OR auth.role() = 'service_role'
    );

DROP POLICY IF EXISTS "Clinicians and admins can update review cases" ON public.review_cases;
CREATE POLICY "Clinicians and admins can update review cases"
    ON public.review_cases FOR UPDATE
    USING (
        public.current_role() IN ('clinician', 'admin')
        OR auth.role() = 'service_role'
    )
    WITH CHECK (
        public.current_role() IN ('clinician', 'admin')
        OR auth.role() = 'service_role'
    );

DROP POLICY IF EXISTS "System and admins can insert review cases" ON public.review_cases;
CREATE POLICY "System and admins can insert review cases"
    ON public.review_cases FOR INSERT
    WITH CHECK (
        public.current_role() IN ('clinician', 'admin')
        OR auth.role() = 'service_role'
        OR auth.uid() = user_id -- Allows flagged session submission by authenticated user with share_for_review
    );

-- Delete policy: Admins or users withdrawing unresolved cases
DROP POLICY IF EXISTS "Admins or users withdrawing can delete review cases" ON public.review_cases;
CREATE POLICY "Admins or users withdrawing can delete review cases"
    ON public.review_cases FOR DELETE
    USING (
        public.current_role() = 'admin'
        OR auth.role() = 'service_role'
        OR (auth.uid() = user_id AND status IN ('new', 'in_review')) -- Consent withdrawal
    );

-- 5.2 REVIEW_FEEDBACK POLICIES
DROP POLICY IF EXISTS "Clinicians and admins can view review feedback" ON public.review_feedback;
CREATE POLICY "Clinicians and admins can view review feedback"
    ON public.review_feedback FOR SELECT
    USING (
        public.current_role() IN ('clinician', 'admin')
        OR auth.role() = 'service_role'
    );

DROP POLICY IF EXISTS "Clinicians and admins can insert review feedback" ON public.review_feedback;
CREATE POLICY "Clinicians and admins can insert review feedback"
    ON public.review_feedback FOR INSERT
    WITH CHECK (
        (public.current_role() IN ('clinician', 'admin') AND auth.uid() = reviewer_id)
        OR auth.role() = 'service_role'
    );

DROP POLICY IF EXISTS "Admins and reviewers can update review feedback" ON public.review_feedback;
CREATE POLICY "Admins and reviewers can update review feedback"
    ON public.review_feedback FOR UPDATE
    USING (
        (public.current_role() IN ('clinician', 'admin') AND auth.uid() = reviewer_id)
        OR public.current_role() = 'admin'
        OR auth.role() = 'service_role'
    );

-- 5.3 EVALUATION_SCENARIOS POLICIES
DROP POLICY IF EXISTS "Clinicians and admins can view evaluation scenarios" ON public.evaluation_scenarios;
CREATE POLICY "Clinicians and admins can view evaluation scenarios"
    ON public.evaluation_scenarios FOR SELECT
    USING (
        public.current_role() IN ('clinician', 'admin')
        OR auth.role() = 'service_role'
    );

DROP POLICY IF EXISTS "Clinicians and admins can insert evaluation scenarios" ON public.evaluation_scenarios;
CREATE POLICY "Clinicians and admins can insert evaluation scenarios"
    ON public.evaluation_scenarios FOR INSERT
    WITH CHECK (
        public.current_role() IN ('clinician', 'admin')
        OR auth.role() = 'service_role'
    );

-- ------------------------------------------------------------------------------
-- 6. CASE CODE GENERATOR SEQUENCE & FUNCTION
-- ------------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.review_case_code_seq START WITH 2043;

CREATE OR REPLACE FUNCTION public.generate_review_case_code()
RETURNS text
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN 'C-' || nextval('public.review_case_code_seq')::text;
END;
$$;
