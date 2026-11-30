-- ==============================================================================
-- SafeSteps Health Guidance System - Security & RLS Hardening Migration
-- Migration: 20261130000001_security_and_rls_hardening.sql
-- Resolves: SEC-01 (Role Escalation on INSERT) & SEC-07 (push_subscriptions / notifications RLS)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. SEC-01: PREVENT PRIVILEGE ESCALATION ON PROFILES INSERT
-- ------------------------------------------------------------------------------

-- Ensure non-admin users cannot insert arbitrary roles ('admin' or 'clinician')
CREATE OR REPLACE FUNCTION public.handle_profile_role_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- If caller is not service_role or active admin, enforce default 'user' role
    IF auth.role() != 'service_role' AND public.current_role() != 'admin' THEN
        NEW.role := 'user'::public.user_role;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_profile_role_insert ON public.profiles;
CREATE TRIGGER tr_profile_role_insert
    BEFORE INSERT ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_profile_role_insert();

-- Tighten RLS INSERT policy on profiles table
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
    ON public.profiles FOR INSERT
    WITH CHECK (
        auth.uid() = id
        AND (
            role IS NULL 
            OR role = 'user'::public.user_role 
            OR public.current_role() = 'admin' 
            OR auth.role() = 'service_role'
        )
    );

-- ------------------------------------------------------------------------------
-- 2. SEC-07: PUSH_SUBSCRIPTIONS UPDATE POLICY (Fixes Upsert Failures)
-- ------------------------------------------------------------------------------

DROP POLICY IF EXISTS "Users can update their own push_subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users can update their own push_subscriptions"
    ON public.push_subscriptions FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- ------------------------------------------------------------------------------
-- 3. SEC-07: NOTIFICATIONS INSERT POLICY
-- ------------------------------------------------------------------------------

DROP POLICY IF EXISTS "Users and system can insert notifications" ON public.notifications;
CREATE POLICY "Users and system can insert notifications"
    ON public.notifications FOR INSERT
    WITH CHECK (
        auth.uid() = user_id
        OR auth.role() = 'service_role'
        OR public.current_role() IN ('clinician', 'admin')
    );
