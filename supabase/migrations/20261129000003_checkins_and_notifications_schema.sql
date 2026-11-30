-- ==============================================================================
-- SafeSteps Proactive Check-ins & Notification System Schema
-- Migration: 20261129000003_checkins_and_notifications_schema.sql
--
-- Tables:
-- 1. check_ins: Proactive post-consultation recovery follow-ups.
-- 2. notification_settings: User notification preferences, quiet hours & timezone.
-- 3. push_subscriptions: Web Push (VAPID) client device subscriptions.
-- 4. notifications: In-app notification center queue.
--
-- Security: Strict Owner-Only Row-Level Security (RLS) policies.
-- Privacy: Notifications store zero health details (Caldicott Data Minimisation).
--
-- DO NOT RUN AUTOMATICALLY: Review and apply using sanctioned deployment pipelines.
-- ==============================================================================

-- 1. CHECK-INS TABLE
CREATE TABLE IF NOT EXISTS public.check_ins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    conversation_id UUID REFERENCES public.conversations(id) ON DELETE SET NULL,
    question_key TEXT NOT NULL,
    scheduled_for TIMESTAMPTZ NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('scheduled', 'sent', 'answered', 'skipped', 'cancelled')) DEFAULT 'scheduled',
    answer TEXT CHECK (answer IN ('better', 'same', 'worse')),
    answer_note VARCHAR(300),
    answered_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for check-ins query performance
CREATE INDEX IF NOT EXISTS idx_check_ins_user_status_scheduled
    ON public.check_ins(user_id, status, scheduled_for);

CREATE INDEX IF NOT EXISTS idx_check_ins_due_scheduled
    ON public.check_ins(status, scheduled_for)
    WHERE status = 'scheduled';

-- 2. NOTIFICATION SETTINGS TABLE
CREATE TABLE IF NOT EXISTS public.notification_settings (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    medicine_reminders BOOLEAN NOT NULL DEFAULT true,
    check_ins BOOLEAN NOT NULL DEFAULT true,
    browser_push BOOLEAN NOT NULL DEFAULT false,
    email BOOLEAN NOT NULL DEFAULT false,
    quiet_start VARCHAR(5) NOT NULL DEFAULT '22:00',
    quiet_end VARCHAR(5) NOT NULL DEFAULT '07:00',
    timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. PUSH SUBSCRIPTIONS TABLE
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL UNIQUE,
    keys JSONB NOT NULL,
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_subs_user
    ON public.push_subscriptions(user_id);

-- 4. IN-APP NOTIFICATIONS TABLE
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('check_in', 'medicine_reminder', 'system', 'interaction')),
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    data JSONB,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read
    ON public.notifications(user_id, read_at, created_at DESC);

-- ==============================================================================
-- ROW-LEVEL SECURITY (RLS) POLICIES
-- ==============================================================================

-- Enable RLS on all tables
ALTER TABLE public.check_ins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- 1. Check-ins: Owner-only access
CREATE POLICY "Users can view their own check_ins"
    ON public.check_ins FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own check_ins"
    ON public.check_ins FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own check_ins"
    ON public.check_ins FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own check_ins"
    ON public.check_ins FOR DELETE
    USING (auth.uid() = user_id);

-- 2. Notification Settings: Owner-only access
CREATE POLICY "Users can view their own notification_settings"
    ON public.notification_settings FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own notification_settings"
    ON public.notification_settings FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own notification_settings"
    ON public.notification_settings FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own notification_settings"
    ON public.notification_settings FOR DELETE
    USING (auth.uid() = user_id);

-- 3. Push Subscriptions: Owner-only access
CREATE POLICY "Users can view their own push_subscriptions"
    ON public.push_subscriptions FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own push_subscriptions"
    ON public.push_subscriptions FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own push_subscriptions"
    ON public.push_subscriptions FOR DELETE
    USING (auth.uid() = user_id);

-- 4. Notifications: Owner-only access
CREATE POLICY "Users can view their own notifications"
    ON public.notifications FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own notifications"
    ON public.notifications FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own notifications"
    ON public.notifications FOR DELETE
    USING (auth.uid() = user_id);
