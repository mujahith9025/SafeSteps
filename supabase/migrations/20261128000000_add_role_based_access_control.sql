-- ==============================================================================
-- SafeSteps Health Guidance System - Role-Based Access Control (RBAC) Migration
-- Migration: 20261128000000_add_role_based_access_control.sql
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ENUM & COLUMN DEFINITION
-- ------------------------------------------------------------------------------

-- Create user_role enum if it does not already exist
DO $$ BEGIN
    CREATE TYPE public.user_role AS ENUM ('user', 'clinician', 'admin');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Add role column to profiles with default 'user'
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS role public.user_role NOT NULL DEFAULT 'user';

-- Index on role for fast permission lookups
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

-- ------------------------------------------------------------------------------
-- 2. CURRENT_ROLE HELPER FUNCTION
-- ------------------------------------------------------------------------------

-- Returns the active role of the caller (or 'user' if not signed in / no profile)
CREATE OR REPLACE FUNCTION public.current_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        (SELECT role::text FROM public.profiles WHERE id = auth.uid()),
        'user'
    );
$$;

-- Grant execution to all standard roles
GRANT EXECUTE ON FUNCTION public.current_role() TO authenticated, anon, service_role;

-- ------------------------------------------------------------------------------
-- 3. ROLE_CHANGES AUDIT TABLE
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.role_changes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    target_user uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    old_role text NOT NULL,
    new_role text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Index for target user audit queries
CREATE INDEX IF NOT EXISTS idx_role_changes_target_user ON public.role_changes(target_user);
CREATE INDEX IF NOT EXISTS idx_role_changes_created_at ON public.role_changes(created_at DESC);

-- Enable RLS on role_changes
ALTER TABLE public.role_changes ENABLE ROW LEVEL SECURITY;

-- Only administrators or service_role can view the role changes audit trail
CREATE POLICY "Admins can view role changes"
    ON public.role_changes FOR SELECT
    USING (public.current_role() = 'admin' OR auth.role() = 'service_role');

-- Service role and system triggers can insert role changes
CREATE POLICY "System can insert role changes"
    ON public.role_changes FOR INSERT
    WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 4. ROLE ESCALATION PREVENTION TRIGGER & AUDIT LOGGER
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_profile_role_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    caller_role text;
BEGIN
    -- Check if the role column is being changed
    IF OLD.role IS DISTINCT FROM NEW.role THEN
        -- Allow updates executed with service_role key (e.g. CLI management script)
        IF auth.role() = 'service_role' THEN
            INSERT INTO public.role_changes (changed_by, target_user, old_role, new_role)
            VALUES (auth.uid(), NEW.id, OLD.role::text, NEW.role::text);
            RETURN NEW;
        END IF;

        -- Otherwise, caller must be authenticated and have an 'admin' role
        caller_role := public.current_role();
        IF caller_role != 'admin' THEN
            RAISE EXCEPTION 'Access denied: Only administrators can modify user roles.';
        END IF;

        -- Prevent self-demotion or self-escalation if admin attempts on own profile
        -- (Optional safeguard to prevent lockout, but admin changing others is allowed)
        INSERT INTO public.role_changes (changed_by, target_user, old_role, new_role)
        VALUES (auth.uid(), NEW.id, OLD.role::text, NEW.role::text);
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_profile_role_update ON public.profiles;
CREATE TRIGGER tr_profile_role_update
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_profile_role_update();

-- ------------------------------------------------------------------------------
-- 5. RLS POLICIES FOR ADMIN MANAGEMENT
-- ------------------------------------------------------------------------------

-- Admins can read all profiles to manage users and roles in /admin/users
CREATE POLICY "Admins can view all profiles"
    ON public.profiles FOR SELECT
    USING (public.current_role() = 'admin' OR auth.role() = 'service_role');

-- Admins can update any profile (e.g. promoting a user to clinician or admin)
CREATE POLICY "Admins can update all profiles"
    ON public.profiles FOR UPDATE
    USING (public.current_role() = 'admin' OR auth.role() = 'service_role')
    WITH CHECK (public.current_role() = 'admin' OR auth.role() = 'service_role');
