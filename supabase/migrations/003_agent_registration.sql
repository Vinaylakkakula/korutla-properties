-- ==============================================================================
-- 003_agent_registration.sql  -  agents can create their own account
-- Run AFTER 001 and 002. Idempotent; does not delete data.
--
-- Flow: a person signs in with an email code, fills the agent form
-- (register_as_agent) -> an agent record is created with status 'pending'.
-- Nothing is granted until an administrator approves it
-- (admin_set_agent_status). Only then does the profile become role 'agent' and
-- the agent appear on the public site / receive assigned leads.
-- ==============================================================================

ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'approved';  -- existing agents stay approved
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'agents_status_check') THEN
    ALTER TABLE public.agents ADD CONSTRAINT agents_status_check CHECK (status IN ('pending', 'approved', 'rejected'));
  END IF;
END $$;

-- The row policy below reads this column for anonymous visitors too.
GRANT SELECT (status) ON public.agents TO anon;

-- Only approved agents are public; applicants can see their own row; admins see all.
DROP POLICY IF EXISTS agents_select_public ON public.agents;
DROP POLICY IF EXISTS agents_select_visible ON public.agents;
CREATE POLICY agents_select_visible ON public.agents FOR SELECT TO anon, authenticated
  USING (status = 'approved' OR user_id = auth.uid() OR public.is_admin());

-- Agent access requires an APPROVED agent record and an active 'agent' profile.
CREATE OR REPLACE FUNCTION public.current_agent_id()
RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT a.id
  FROM public.agents a
  JOIN public.profiles p ON p.id = a.user_id
  WHERE a.user_id = auth.uid() AND a.status = 'approved' AND p.role = 'agent' AND p.is_active
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.current_agent_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_agent_id() TO authenticated;

-- Self-registration. Uses the CONFIRMED email of the signed-in user; creates a pending application.
CREATE OR REPLACE FUNCTION public.register_as_agent(
  p_name TEXT, p_phone TEXT, p_experience TEXT, p_areas TEXT[], p_about TEXT
) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  v_email TEXT;
  v_id TEXT;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Please sign in first' USING ERRCODE = '42501'; END IF;
  SELECT u.email INTO v_email FROM auth.users u WHERE u.id = uid AND u.email_confirmed_at IS NOT NULL;
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Sign in with a verified email address to register as an agent' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = uid AND role = 'admin') THEN
    RAISE EXCEPTION 'Administrator accounts cannot register as agents' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.agents WHERE user_id = uid) THEN
    RAISE EXCEPTION 'You already have an agent account or application' USING ERRCODE = '23505';
  END IF;
  IF length(trim(coalesce(p_name, ''))) < 2 THEN RAISE EXCEPTION 'Name is required' USING ERRCODE = '22023'; END IF;
  IF coalesce(p_phone, '') !~ '^\+?[0-9 -]{10,15}$' THEN RAISE EXCEPTION 'Enter a valid phone number' USING ERRCODE = '22023'; END IF;

  v_id := 'agent-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
  INSERT INTO public.agents (id, name, phone, email, photo, is_verified, experience, areas_covered, about, user_id, status)
  VALUES (
    v_id, left(trim(p_name), 100), trim(p_phone), v_email, '', false,
    nullif(left(trim(coalesce(p_experience, '')), 40), ''),
    COALESCE(p_areas, ARRAY[]::TEXT[]),
    nullif(left(trim(coalesce(p_about, '')), 1500), ''),
    uid, 'pending'
  );
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.register_as_agent(TEXT, TEXT, TEXT, TEXT[], TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_as_agent(TEXT, TEXT, TEXT, TEXT[], TEXT) TO authenticated;

-- Admin decision. Approving promotes the linked profile to 'agent'; rejecting demotes it.
CREATE OR REPLACE FUNCTION public.admin_set_agent_status(p_agent TEXT, p_status TEXT)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user UUID;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501'; END IF;
  IF p_status NOT IN ('pending', 'approved', 'rejected') THEN RAISE EXCEPTION 'Invalid status' USING ERRCODE = '22023'; END IF;

  UPDATE public.agents SET status = p_status WHERE id = p_agent RETURNING user_id INTO v_user;
  IF NOT FOUND THEN RAISE EXCEPTION 'Agent not found' USING ERRCODE = 'P0002'; END IF;

  IF v_user IS NOT NULL THEN
    IF p_status = 'approved' THEN
      UPDATE public.profiles SET role = 'agent' WHERE id = v_user AND role IN ('buyer', 'seller');
    ELSE
      UPDATE public.profiles SET role = 'buyer' WHERE id = v_user AND role = 'agent';
    END IF;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_agent_status(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_agent_status(TEXT, TEXT) TO authenticated;
