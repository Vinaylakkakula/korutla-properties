-- ==============================================================================
-- 004_direct_agent_registration.sql  -  direct (instant) agent registration
-- Run AFTER 001_secure_auth_and_rls.sql (safe whether or not 002/003 were run).
-- Idempotent; does not delete data.
--
-- Flow: a user selects "Property Agent" on /signin (or opens /agent/register),
-- verifies their email with an OTP, and submits their agent details
-- (register_as_agent) -> an approved agent record is created immediately and
-- their profile role becomes 'agent' with instant access to /agent.
-- Admins can still verify, edit, reject/suspend, or delete any agent in
-- Admin > Agents.
-- ==============================================================================

-- Ensure prerequisite columns from 002 / 003 exist.
ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'approved';
ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS office_location TEXT;
ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS lat NUMERIC;
ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS lng NUMERIC;
ALTER TABLE public.inquiries ADD COLUMN IF NOT EXISTS agent_notes TEXT;
ALTER TABLE public.property_visits ADD COLUMN IF NOT EXISTS agent_notes TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'agents_status_check') THEN
    ALTER TABLE public.agents ADD CONSTRAINT agents_status_check CHECK (status IN ('pending', 'approved', 'rejected'));
  END IF;
END $$;

GRANT SELECT (status, office_location, lat, lng) ON public.agents TO anon;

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

-- Allow the trusted link/registration functions to promote buyer/seller -> agent.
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

-- Link a signed-in user to a pre-created agent record with the same CONFIRMED email.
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
   WHERE lower(a.email) = lower(v_email) AND a.user_id IS NULL AND a.status <> 'rejected'
   ORDER BY a.created_at LIMIT 1
   FOR UPDATE;
  IF v_agent IS NULL THEN RETURN FALSE; END IF;

  UPDATE public.agents SET user_id = uid, status = 'approved' WHERE id = v_agent;

  PERFORM set_config('app.allow_agent_link', 'on', true);
  UPDATE public.profiles SET role = 'agent' WHERE id = uid AND role IN ('buyer', 'seller');
  PERFORM set_config('app.allow_agent_link', 'off', true);
  RETURN TRUE;
END;
$$;
REVOKE ALL ON FUNCTION public.link_agent_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.link_agent_account() TO authenticated;

-- Direct agent registration: creates an approved agent record & grants 'agent' role immediately.
DROP FUNCTION IF EXISTS public.register_as_agent(TEXT, TEXT, TEXT, TEXT[], TEXT);
DROP FUNCTION IF EXISTS public.register_as_agent(TEXT, TEXT, TEXT, TEXT[], TEXT, TEXT);
DROP FUNCTION IF EXISTS public.register_as_agent(TEXT, TEXT, TEXT, TEXT[], TEXT, TEXT, TEXT, NUMERIC, NUMERIC);

CREATE OR REPLACE FUNCTION public.register_as_agent(
  p_name TEXT,
  p_phone TEXT,
  p_experience TEXT,
  p_areas TEXT[],
  p_about TEXT,
  p_photo TEXT DEFAULT '',
  p_office_location TEXT DEFAULT '',
  p_lat NUMERIC DEFAULT NULL,
  p_lng NUMERIC DEFAULT NULL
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
  v_photo TEXT;
  v_office TEXT;
  v_lat NUMERIC;
  v_lng NUMERIC;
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

  v_photo := left(trim(coalesce(p_photo, '')), 500);
  IF v_photo <> '' AND v_photo !~ '^https?://' THEN
    v_photo := '';
  END IF;

  v_office := nullif(left(trim(coalesce(p_office_location, '')), 250), '');
  v_lat := CASE WHEN p_lat BETWEEN -90 AND 90 THEN p_lat ELSE NULL END;
  v_lng := CASE WHEN p_lng BETWEEN -180 AND 180 THEN p_lng ELSE NULL END;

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
        photo = CASE WHEN v_photo <> '' THEN v_photo ELSE photo END,
        experience = COALESCE(nullif(left(trim(coalesce(p_experience, '')), 40), ''), experience),
        areas_covered = CASE WHEN COALESCE(array_length(p_areas, 1), 0) > 0 THEN p_areas ELSE areas_covered END,
        about = COALESCE(nullif(left(trim(coalesce(p_about, '')), 1500), ''), about),
        office_location = COALESCE(v_office, office_location),
        lat = COALESCE(v_lat, lat),
        lng = COALESCE(v_lng, lng)
    WHERE id = v_existing_id;
    v_id := v_existing_id;
  ELSE
    v_id := 'agent-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    INSERT INTO public.agents (
      id, name, phone, email, photo, is_verified, experience, areas_covered, about,
      office_location, lat, lng, user_id, status
    )
    VALUES (
      v_id, left(trim(p_name), 100), trim(p_phone), v_email, v_photo, false,
      nullif(left(trim(coalesce(p_experience, '')), 40), ''),
      COALESCE(p_areas, ARRAY[]::TEXT[]),
      nullif(left(trim(coalesce(p_about, '')), 1500), ''),
      v_office, v_lat, v_lng, uid, 'approved'
    );
  END IF;

  PERFORM set_config('app.allow_agent_link', 'on', true);
  UPDATE public.profiles
  SET role = 'agent',
      photo = CASE WHEN v_photo <> '' THEN v_photo ELSE photo END
  WHERE id = uid AND role IN ('buyer', 'seller');
  PERFORM set_config('app.allow_agent_link', 'off', true);

  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.register_as_agent(TEXT, TEXT, TEXT, TEXT[], TEXT, TEXT, TEXT, NUMERIC, NUMERIC) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_as_agent(TEXT, TEXT, TEXT, TEXT[], TEXT, TEXT, TEXT, NUMERIC, NUMERIC) TO authenticated;

-- Admin decision: approve or suspend/reject an agent.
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

-- Allow signed-in users to upload their optional agent profile photo under agents/<uid>/
DROP POLICY IF EXISTS property_images_user_agent_photo_insert ON storage.objects;
CREATE POLICY property_images_user_agent_photo_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'property-images'
    AND (storage.foldername(name))[1] = 'agents'
    AND (storage.foldername(name))[2] = auth.uid()::text
  );
