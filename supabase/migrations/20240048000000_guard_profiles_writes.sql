-- SECURITY: only staff can write to profiles from a user session.
--
-- 20240029000000_fix_profiles_update_rls.sql removed a policy that was too wide.
-- This migration repeats that removal, so it is enough on its own if the earlier
-- one was never applied, and adds a trigger that enforces the rule whatever
-- policies exist on the table (including any created by hand in the dashboard).
--
-- Not affected:
--   * server code using the service-role key (sign-up, whats-new, admin create)
--   * SECURITY DEFINER functions (verify_and_consume_quota, confirm_plan_order),
--     which run as their owner
--   * admins editing users with their own session (PATCH /api/admin/users/[userId])
--
-- Safe to run more than once.

BEGIN;

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;

-- SECURITY DEFINER so the lookup doesn't go through the RLS policies of profiles.
-- It only ever answers for the caller.
CREATE OR REPLACE FUNCTION public.current_user_is_staff()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin', 'super_admin')
  );
$$;

REVOKE ALL ON FUNCTION public.current_user_is_staff() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_is_staff() TO anon, authenticated, service_role;

-- Must stay SECURITY INVOKER: current_user is how a direct request from a user
-- session is told apart from trusted server code and SECURITY DEFINER functions.
CREATE OR REPLACE FUNCTION public.guard_profiles_write()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') AND NOT public.current_user_is_staff() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profiles_write ON public.profiles;
CREATE TRIGGER trg_guard_profiles_write
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profiles_write();

COMMIT;
