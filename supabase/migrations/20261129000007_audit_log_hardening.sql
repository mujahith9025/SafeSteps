-- ==============================================================================
-- SafeSteps Health Guidance System - Level 3 Audit Log Hardening & Purge Retention
-- Migration: 20261129000007_audit_log_hardening.sql
-- ==============================================================================

-- 1. ADD ACTOR_ROLE AND OUTCOME COLUMNS TO AUDIT_LOG
ALTER TABLE public.audit_log ADD COLUMN IF NOT EXISTS actor_role text;
ALTER TABLE public.audit_log ADD COLUMN IF NOT EXISTS outcome text DEFAULT 'success';

-- 2. CREATE PURGE FUNCTION FOR AUDIT RETENTION (12 MONTHS)
-- Deletes audit entries older than the retention window (default 12 months)
CREATE OR REPLACE FUNCTION public.purge_old_audit_log(p_retention_months int DEFAULT 12)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_deleted_count int;
BEGIN
    DELETE FROM public.audit_log
    WHERE created_at < (clock_timestamp() - (p_retention_months || ' months')::interval);
    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
    RETURN v_deleted_count;
END;
$$;
