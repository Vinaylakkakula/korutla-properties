-- ==============================================================================
-- 002_agent_accounts.sql  -  separate accounts for agents
-- Run AFTER 001_secure_auth_and_rls.sql. Idempotent; does not delete data.
--
-- How an agent gets an account:
--   1. Admin creates the agent under Admin > Agents using the agent's login email.
--   2. The agent signs in at /signin with an email code for that same address.
--   3. On sign-in the app calls link_agent_account(), which (only for an email
--      that Supabase has confirmed) links the login to the agent record and sets
--      the profile role to 'agent'.
-- Agents then see ONLY inquiries / visits assigned to them (enforced by RLS +
-- triggers below), plus listings they created or that are assigned to them.
-- ==============================================================================

ALTER TABLE public.inquiries       ADD COLUMN IF NOT EXISTS agent_notes TEXT;
ALTER TABLE public.property_visits ADD COLUMN IF NOT EXISTS agent_notes TEXT;

-- An agent identity only counts while the linked profile is an active 'agent'.
-- (Demoting the user in Admin > Users immediately removes their agent access.)
CREATE OR REPLACE FUNCTION public.current_agent_id()
RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT a.id
  FROM public.agents a
  JOIN public.profiles p ON p.id = a.user_id
  WHERE a.user_id = auth.uid() AND p.role = 'agent' AND p.is_active
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.current_agent_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_agent_id() TO authenticated;

-- Allow the trusted link function (below) to set the role; everyone else is still blocked.
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active OR NEW.id IS DISTINCT FROM OLD.id)
     AND auth.uid() IS NOT NULL
     AND NOT public.is_admin()
     AND COALESCE(current_setting('app.allow_agent_link', true), '') <> 'on' THEN
    RAISE EXCEPTION 'Not allowed to change role, status or id' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

-- Link the signed-in user to the agent record that has the same CONFIRMED email.
CREATE OR REPLACE FUNCTION public.link_agent_account()
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  v_email TEXT;
  v_agent TEXT;
BEGIN
  IF uid IS NULL THEN RETURN FALSE; END IF;
  IF EXISTS (SELECT 1 FROM public.agents WHERE user_id = uid) THEN RETURN FALSE; END IF;

  SELECT u.email INTO v_email FROM auth.users u WHERE u.id = uid AND u.email_confirmed_at IS NOT NULL;
  IF v_email IS NULL THEN RETURN FALSE; END IF;

  SELECT a.id INTO v_agent FROM public.agents a
   WHERE lower(a.email) = lower(v_email) AND a.user_id IS NULL
   ORDER BY a.created_at LIMIT 1
   FOR UPDATE;
  IF v_agent IS NULL THEN RETURN FALSE; END IF;

  UPDATE public.agents SET user_id = uid WHERE id = v_agent;

  PERFORM set_config('app.allow_agent_link', 'on', true);
  UPDATE public.profiles SET role = 'agent' WHERE id = uid AND role IN ('buyer', 'seller');
  PERFORM set_config('app.allow_agent_link', 'off', true);
  RETURN TRUE;
END;
$$;
REVOKE ALL ON FUNCTION public.link_agent_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.link_agent_account() TO authenticated;

-- Assigned agents may change ONLY status and their own notes on an inquiry.
CREATE OR REPLACE FUNCTION public.guard_inquiry_update()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() THEN RETURN NEW; END IF;
  IF (to_jsonb(NEW) - ARRAY['status', 'agent_notes', 'updated_at'])
     IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['status', 'agent_notes', 'updated_at']) THEN
    RAISE EXCEPTION 'Agents can only change the status and their notes on an inquiry' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_inquiry_update ON public.inquiries;
CREATE TRIGGER guard_inquiry_update BEFORE UPDATE ON public.inquiries
  FOR EACH ROW EXECUTE FUNCTION public.guard_inquiry_update();

-- Visits: admin = anything; assigned agent = status + own notes only; owner = cancel only.
CREATE OR REPLACE FUNCTION public.guard_visit_update()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() THEN RETURN NEW; END IF;

  IF OLD.agent_id IS NOT NULL AND OLD.agent_id = public.current_agent_id() THEN
    IF (to_jsonb(NEW) - ARRAY['status', 'agent_notes', 'updated_at'])
       IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['status', 'agent_notes', 'updated_at']) THEN
      RAISE EXCEPTION 'Agents can only change the status and their notes on a visit' USING ERRCODE = '42501';
    END IF;
    IF NEW.status NOT IN ('approved', 'rejected', 'completed', 'cancelled', 'pending') THEN
      RAISE EXCEPTION 'Invalid visit status' USING ERRCODE = '22023';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.user_id = auth.uid()::text
     AND NEW.status = 'cancelled'
     AND (to_jsonb(NEW) - ARRAY['status', 'updated_at']) IS NOT DISTINCT FROM (to_jsonb(OLD) - ARRAY['status', 'updated_at']) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'You can only cancel your own visit' USING ERRCODE = '42501';
END;
$$;

-- A listing created by an agent is automatically attributed to that agent (still pending approval).
CREATE OR REPLACE FUNCTION public.guard_property_write()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.created_by IS NULL THEN NEW.created_by := auth.uid(); END IF;
    IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
      NEW.publish_status := 'pending';
      NEW.is_featured := false;
      NEW.is_premium := false;
      NEW.is_verified := false;
      NEW.created_by := auth.uid();
      NEW.agent_id := public.current_agent_id();
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.publish_status = 'published' AND OLD.publish_status IS DISTINCT FROM 'published' THEN
      NEW.approved_at := now();
      NEW.approved_by := auth.uid();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Agents can see listings assigned to them even before publication.
DROP POLICY IF EXISTS properties_select_assigned_agent ON public.properties;
CREATE POLICY properties_select_assigned_agent ON public.properties FOR SELECT TO authenticated
  USING (agent_id IS NOT NULL AND agent_id = public.current_agent_id());
