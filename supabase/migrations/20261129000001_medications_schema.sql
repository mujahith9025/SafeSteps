-- =============================================================================
-- Migration: Medications & Reminders Schema (SafeSteps Multi-Agent System)
-- Description: Creates user_medicines and reminder_events tables with RLS.
-- DO NOT RUN AUTOMATICALLY (As requested by user instruction)
-- INVARIANT: notes and dose_text are strictly private to the user and must NEVER
--            be exported to audit logs or telemetry tables.
-- =============================================================================

-- 1. Create user_medicines table
CREATE TABLE IF NOT EXISTS public.user_medicines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name VARCHAR(60) NOT NULL,
    generic_name TEXT,
    purpose TEXT,
    schedule JSONB NOT NULL DEFAULT '{"days": [], "times": []}'::jsonb,
    dose_text TEXT, -- Free text entered by user, shown back ONLY to them
    start_date DATE NOT NULL DEFAULT CURRENT_DATE,
    end_date DATE,
    reminders_enabled BOOLEAN NOT NULL DEFAULT true,
    paused BOOLEAN NOT NULL DEFAULT false,
    notes TEXT, -- Strictly private notes, never logged
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Constraints
    CONSTRAINT chk_medicine_name_len CHECK (char_length(trim(name)) >= 1 AND char_length(name) <= 60)
);

-- 2. Create reminder_events table
CREATE TABLE IF NOT EXISTS public.reminder_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    medicine_id UUID NOT NULL REFERENCES public.user_medicines(id) ON DELETE CASCADE,
    scheduled_for TIMESTAMPTZ NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'taken', 'skipped')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Indexes for fast retrieval and scheduled reminders
CREATE INDEX IF NOT EXISTS idx_user_medicines_user_id ON public.user_medicines(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_medicines_active ON public.user_medicines(user_id, paused, reminders_enabled);
CREATE INDEX IF NOT EXISTS idx_reminder_events_user_sched ON public.reminder_events(user_id, scheduled_for DESC, status);
CREATE INDEX IF NOT EXISTS idx_reminder_events_med ON public.reminder_events(medicine_id, scheduled_for);

-- 4. Enable Row-Level Security (RLS) - Owner-only access
ALTER TABLE public.user_medicines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminder_events ENABLE ROW LEVEL SECURITY;

-- 5. RLS Policies for user_medicines
DROP POLICY IF EXISTS "Users can view own medicines" ON public.user_medicines;
CREATE POLICY "Users can view own medicines"
    ON public.user_medicines FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own medicines" ON public.user_medicines;
CREATE POLICY "Users can insert own medicines"
    ON public.user_medicines FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own medicines" ON public.user_medicines;
CREATE POLICY "Users can update own medicines"
    ON public.user_medicines FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own medicines" ON public.user_medicines;
CREATE POLICY "Users can delete own medicines"
    ON public.user_medicines FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

-- 6. RLS Policies for reminder_events
DROP POLICY IF EXISTS "Users can view own reminder events" ON public.reminder_events;
CREATE POLICY "Users can view own reminder events"
    ON public.reminder_events FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own reminder events" ON public.reminder_events;
CREATE POLICY "Users can insert own reminder events"
    ON public.reminder_events FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own reminder events" ON public.reminder_events;
CREATE POLICY "Users can update own reminder events"
    ON public.reminder_events FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own reminder events" ON public.reminder_events;
CREATE POLICY "Users can delete own reminder events"
    ON public.reminder_events FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

-- 7. Service role bypass policy for backend reminder workers
DROP POLICY IF EXISTS "Service role manages reminder events" ON public.reminder_events;
CREATE POLICY "Service role manages reminder events"
    ON public.reminder_events FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);
