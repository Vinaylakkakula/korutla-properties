-- ==============================================================================
-- 004_direct_agent_registration.sql  -  direct (instant) agent registration
-- Run AFTER 001, 002, and 003. Idempotent; does not delete data.
--
-- Flow: a user selects "Property Agent" on /signin (or opens /agent/register),
-- verifies their email with an OTP, and submits their agent details
-- (register_as_agent) -> an approved agent record is created immediately and
-- their profile role becomes 'agent' with instant access to /agent.
-- Admins can still verify, edit, reject/suspend, or delete any agent in
-- Admin > Agents.
-- ==============================================================================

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
  v_existing_id TEXT;
  v_existing_status TEXT;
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

  -- If an admin pre-created an unlinked agent row for this email, link & activate it.
  SELECT a.id, a.status INTO v_existing_id, v_existing_status
  FROM public.agents a
  WHERE lower(a.email) = lower(v_email) AND a.user_id IS NULL
  ORDER BY a.created_at LIMIT 1
  FOR UPDATE;

  IF v_existing_id IS NOT NULL THEN
    IF v_existing_status = 'rejected' THEN
      RAISE EXCEPTION 'This agent account has been disabled. Please contact support.' USING ERRCODE = '42501';
    END IF;
    UPDATE public.agents
    SET user_id = uid,
        status = 'approved',
        name = left(trim(p_name), 100),
        phone = trim(p_phone),
        experience = COALESCE(nullif(left(trim(coalesce(p_experience, '')), 40), ''), experience),
        areas_covered = CASE WHEN COALESCE(array_length(p_areas, 1), 0) > 0 THEN p_areas ELSE areas_covered END,
        about = COALESCE(nullif(left(trim(coalesce(p_about, '')), 1500), ''), about)
    WHERE id = v_existing_id;
    v_id := v_existing_id;
  ELSE
    v_id := 'agent-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    INSERT INTO public.agents (id, name, phone, email, photo, is_verified, experience, areas_covered, about, user_id, status)
    VALUES (
      v_id, left(trim(p_name), 100), trim(p_phone), v_email, '', false,
      nullif(left(trim(coalesce(p_experience, '')), 40), ''),
      COALESCE(p_areas, ARRAY[]::TEXT[]),
      nullif(left(trim(coalesce(p_about, '')), 1500), ''),
      uid, 'approved'
    );
  END IF;

  PERFORM set_config('app.allow_agent_link', 'on', true);
  UPDATE public.profiles SET role = 'agent' WHERE id = uid AND role IN ('buyer', 'seller');
  PERFORM set_config('app.allow_agent_link', 'off', true);

  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.register_as_agent(TEXT, TEXT, TEXT, TEXT[], TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_as_agent(TEXT, TEXT, TEXT, TEXT[], TEXT) TO authenticated;
