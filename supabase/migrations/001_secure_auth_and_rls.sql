-- ==============================================================================
-- KORUTLA PROPERTIES — MIGRATION 001: OTP AUTH, ADMIN ROLES, SECURE RLS
--
-- Safe to run on an EXISTING project: it never drops tables or deletes rows.
-- It is idempotent (can be re-run). Run it in Supabase Dashboard -> SQL Editor.
--
-- Fresh project?  Run supabase/schema.sql FIRST, then this file.
-- Existing project? Run only this file.
--
-- What it does
--   1. Adds missing columns/tables (publish workflow, notes, localities,
--      notifications, audit log, reviews moderation).
--   2. Replaces every permissive RLS policy with least-privilege policies.
--   3. Replaces "GRANT ALL TO anon" with column/table level least-privilege grants.
--   4. Adds database-controlled admin role (is_admin()) — never trusts
--      user_metadata or the email address.
--   5. Hides sensitive detail columns (street address, gallery, agent phone/email)
--      from the anonymous role at the database level.
--   6. Locks the property-images storage bucket to administrators for writes.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 0. EXTENSIONS
-- ------------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ------------------------------------------------------------------------------
-- 1. PROFILES
-- ------------------------------------------------------------------------------
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
-- Phone-OTP users have no email address.
ALTER TABLE public.profiles ALTER COLUMN email DROP NOT NULL;
ALTER TABLE public.profiles ALTER COLUMN name SET DEFAULT 'Member';

-- ------------------------------------------------------------------------------
-- 2. AGENTS  (optional link to an auth user so an agent can log in and see own leads)
-- ------------------------------------------------------------------------------
ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- ------------------------------------------------------------------------------
-- 3. ROLE HELPERS  (SECURITY DEFINER so they can read profiles through RLS)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin' AND p.is_active
  );
$$;

CREATE OR REPLACE FUNCTION public.current_agent_id()
RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT a.id FROM public.agents a WHERE a.user_id = auth.uid() LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_agent_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.current_agent_id() TO authenticated;

-- ------------------------------------------------------------------------------
-- 4. PROPERTIES: publish workflow
-- ------------------------------------------------------------------------------
-- Existing rows become 'published' (so nothing disappears), new rows default to 'pending'.
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS publish_status TEXT NOT NULL DEFAULT 'published';
ALTER TABLE public.properties ALTER COLUMN publish_status SET DEFAULT 'pending';
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS plot_area NUMERIC;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS built_up_area NUMERIC;
ALTER TABLE public.properties ALTER COLUMN id SET DEFAULT ('prop-' || replace(gen_random_uuid()::text, '-', ''));

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'properties_publish_status_check') THEN
    ALTER TABLE public.properties
      ADD CONSTRAINT properties_publish_status_check
      CHECK (publish_status IN ('draft', 'pending', 'published', 'rejected'));
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 5. INQUIRIES / VISITS / REVIEWS: extra columns
-- ------------------------------------------------------------------------------
ALTER TABLE public.inquiries ADD COLUMN IF NOT EXISTS agent_id TEXT REFERENCES public.agents(id) ON DELETE SET NULL;
ALTER TABLE public.inquiries ADD COLUMN IF NOT EXISTS admin_notes TEXT;
ALTER TABLE public.inquiries ADD COLUMN IF NOT EXISTS follow_up_at TIMESTAMPTZ;
ALTER TABLE public.inquiries ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE public.inquiries ALTER COLUMN id SET DEFAULT ('inq-' || replace(gen_random_uuid()::text, '-', ''));

ALTER TABLE public.property_visits ADD COLUMN IF NOT EXISTS agent_id TEXT REFERENCES public.agents(id) ON DELETE SET NULL;
ALTER TABLE public.property_visits ADD COLUMN IF NOT EXISTS admin_notes TEXT;
ALTER TABLE public.property_visits ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE public.property_visits ALTER COLUMN id SET DEFAULT ('vis-' || replace(gen_random_uuid()::text, '-', ''));
ALTER TABLE public.property_visits ALTER COLUMN status SET DEFAULT 'pending';

-- Widen the visit status list: pending/approved/rejected added, old values stay valid.
DO $$
DECLARE c RECORD;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.property_visits'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.property_visits DROP CONSTRAINT %I', c.conname);
  END LOOP;
  ALTER TABLE public.property_visits
    ADD CONSTRAINT property_visits_status_check
    CHECK (status IN ('pending', 'approved', 'rejected', 'scheduled', 'completed', 'cancelled'));
END $$;

-- Reviews that existed before this migration were already public: approve them ONCE
-- (only when the column is created now), so re-running never auto-approves new reviews.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'is_approved') THEN
    ALTER TABLE public.reviews ADD COLUMN is_approved BOOLEAN NOT NULL DEFAULT false;
    UPDATE public.reviews SET is_approved = true;
  END IF;
END $$;
ALTER TABLE public.reviews ALTER COLUMN id SET DEFAULT ('rev-' || replace(gen_random_uuid()::text, '-', ''));

-- ------------------------------------------------------------------------------
-- 6. NEW TABLES: localities, notifications, admin_activity_log
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.localities (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT 'Korutla',
  description TEXT NOT NULL DEFAULT '',
  avg_price TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  highlights TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL CHECK (type IN ('inquiry', 'visit', 'listing', 'registration', 'approval', 'system')),
  title TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  agent_id TEXT REFERENCES public.agents(id) ON DELETE SET NULL,
  property_id TEXT,
  property_title TEXT,
  customer_name TEXT,
  customer_phone TEXT,
  customer_email TEXT,
  scheduled_date TEXT,
  scheduled_time TEXT,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_created_idx ON public.notifications (created_at DESC);

CREATE TABLE IF NOT EXISTS public.admin_activity_log (
  id BIGSERIAL PRIMARY KEY,
  actor_id UUID,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT,
  summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_activity_created_idx ON public.admin_activity_log (created_at DESC);

ALTER TABLE public.localities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_activity_log ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------------------
-- 7. TRIGGERS
-- ------------------------------------------------------------------------------

-- 7a. new auth user -> profile. Role is ALWAYS 'buyer'. Metadata is never trusted.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, name, email, phone, role)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'name', ''), NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''), 'Member'),
    NEW.email,
    NULLIF(NEW.phone, ''),
    'buyer'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill profiles for auth users that pre-date this trigger.
INSERT INTO public.profiles (id, name, email, phone, role)
SELECT u.id,
       COALESCE(NULLIF(u.raw_user_meta_data->>'name', ''), NULLIF(split_part(COALESCE(u.email, ''), '@', 1), ''), 'Member'),
       u.email, NULLIF(u.phone, ''), 'buyer'
FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = u.id);

-- 7b. generic updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['profiles', 'properties', 'inquiries', 'property_visits', 'localities']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS set_updated_at ON public.%I', t);
    EXECUTE format('CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', t);
  END LOOP;
END $$;

-- 7c. nobody but an administrator (or the SQL editor / service role) may change role or is_active.
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active OR NEW.id IS DISTINCT FROM OLD.id)
     AND auth.uid() IS NOT NULL
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not allowed to change role, status or id' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS protect_profile_columns ON public.profiles;
CREATE TRIGGER protect_profile_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileged_columns();

-- 7d. properties submitted by ordinary users are always pending and non-featured.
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
DROP TRIGGER IF EXISTS guard_property_write ON public.properties;
CREATE TRIGGER guard_property_write
  BEFORE INSERT OR UPDATE ON public.properties
  FOR EACH ROW EXECUTE FUNCTION public.guard_property_write();

-- 7e. inquiries/visits: force ownership, default agent, rate limit.
CREATE OR REPLACE FUNCTION public.guard_lead_insert()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE recent INT;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    NEW.user_id := auth.uid()::text;
    NEW.status := 'pending';
    IF TG_TABLE_NAME = 'inquiries' THEN
      SELECT count(*) INTO recent FROM public.inquiries WHERE user_id = NEW.user_id AND created_at > now() - interval '1 hour';
    ELSE
      SELECT count(*) INTO recent FROM public.property_visits WHERE user_id = NEW.user_id AND created_at > now() - interval '1 hour';
    END IF;
    IF recent >= 10 THEN
      RAISE EXCEPTION 'Too many requests. Please try again later.' USING ERRCODE = '54000';
    END IF;
  END IF;
  IF NEW.agent_id IS NULL THEN
    SELECT p.agent_id INTO NEW.agent_id FROM public.properties p WHERE p.id = NEW.property_id;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_inquiry_insert ON public.inquiries;
CREATE TRIGGER guard_inquiry_insert BEFORE INSERT ON public.inquiries
  FOR EACH ROW EXECUTE FUNCTION public.guard_lead_insert();
DROP TRIGGER IF EXISTS guard_visit_insert ON public.property_visits;
CREATE TRIGGER guard_visit_insert BEFORE INSERT ON public.property_visits
  FOR EACH ROW EXECUTE FUNCTION public.guard_lead_insert();

-- 7f. a customer may only cancel their own visit; admins/assigned agents may change anything.
CREATE OR REPLACE FUNCTION public.guard_visit_update()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() OR (OLD.agent_id IS NOT NULL AND OLD.agent_id = public.current_agent_id()) THEN
    RETURN NEW;
  END IF;
  IF OLD.user_id = auth.uid()::text
     AND NEW.status = 'cancelled'
     AND NEW.property_id IS NOT DISTINCT FROM OLD.property_id
     AND NEW.user_id IS NOT DISTINCT FROM OLD.user_id
     AND NEW.scheduled_date IS NOT DISTINCT FROM OLD.scheduled_date
     AND NEW.scheduled_time IS NOT DISTINCT FROM OLD.scheduled_time
     AND NEW.agent_id IS NOT DISTINCT FROM OLD.agent_id THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'You can only cancel your own visit' USING ERRCODE = '42501';
END;
$$;
DROP TRIGGER IF EXISTS guard_visit_update ON public.property_visits;
CREATE TRIGGER guard_visit_update BEFORE UPDATE ON public.property_visits
  FOR EACH ROW EXECUTE FUNCTION public.guard_visit_update();

-- 7g. reviews: users can only create unapproved reviews as themselves.
CREATE OR REPLACE FUNCTION public.guard_review_insert()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    NEW.user_id := auth.uid()::text;
    NEW.is_approved := false;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_review_insert ON public.reviews;
CREATE TRIGGER guard_review_insert BEFORE INSERT ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.guard_review_insert();

-- 7h. server-generated notifications (cannot be spoofed by clients).
CREATE OR REPLACE FUNCTION public.notify_on_event()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE prop_title TEXT; prop_agent TEXT;
BEGIN
  IF TG_TABLE_NAME = 'inquiries' THEN
    SELECT title, agent_id INTO prop_title, prop_agent FROM public.properties WHERE id = NEW.property_id;
    INSERT INTO public.notifications (type, title, message, agent_id, property_id, property_title, customer_name, customer_phone, customer_email)
    VALUES ('inquiry', 'New property inquiry', left(NEW.message, 240), COALESCE(NEW.agent_id, prop_agent), NEW.property_id, prop_title, NEW.user_name, NEW.user_phone, NEW.user_email);
  ELSIF TG_TABLE_NAME = 'property_visits' THEN
    SELECT title, agent_id INTO prop_title, prop_agent FROM public.properties WHERE id = NEW.property_id;
    INSERT INTO public.notifications (type, title, message, agent_id, property_id, property_title, customer_name, customer_phone, scheduled_date, scheduled_time)
    VALUES ('visit', 'New site visit request', NEW.user_name || ' requested a visit.', COALESCE(NEW.agent_id, prop_agent), NEW.property_id, prop_title, NEW.user_name, NEW.user_phone, NEW.scheduled_date::text, NEW.scheduled_time);
  ELSIF TG_TABLE_NAME = 'profiles' THEN
    INSERT INTO public.notifications (type, title, message, customer_name, customer_phone, customer_email)
    VALUES ('registration', 'New user registered', COALESCE(NEW.email, NEW.phone, 'A new user') || ' signed in for the first time.', NEW.name, NEW.phone, NEW.email);
  ELSIF TG_TABLE_NAME = 'properties' THEN
    IF TG_OP = 'INSERT' AND NEW.publish_status = 'pending' THEN
      INSERT INTO public.notifications (type, title, message, agent_id, property_id, property_title)
      VALUES ('listing', 'New property awaiting approval', NEW.title, NEW.agent_id, NEW.id, NEW.title);
    ELSIF TG_OP = 'UPDATE' AND NEW.publish_status = 'published' AND OLD.publish_status IS DISTINCT FROM 'published' THEN
      INSERT INTO public.notifications (type, title, message, agent_id, property_id, property_title)
      VALUES ('approval', 'Property published', NEW.title, NEW.agent_id, NEW.id, NEW.title);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS notify_inquiry ON public.inquiries;
CREATE TRIGGER notify_inquiry AFTER INSERT ON public.inquiries FOR EACH ROW EXECUTE FUNCTION public.notify_on_event();
DROP TRIGGER IF EXISTS notify_visit ON public.property_visits;
CREATE TRIGGER notify_visit AFTER INSERT ON public.property_visits FOR EACH ROW EXECUTE FUNCTION public.notify_on_event();
DROP TRIGGER IF EXISTS notify_profile ON public.profiles;
CREATE TRIGGER notify_profile AFTER INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.notify_on_event();
DROP TRIGGER IF EXISTS notify_property ON public.properties;
CREATE TRIGGER notify_property AFTER INSERT OR UPDATE ON public.properties FOR EACH ROW EXECUTE FUNCTION public.notify_on_event();

-- 7i. audit log of administrator actions.
CREATE OR REPLACE FUNCTION public.log_admin_activity()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE r JSONB;
BEGIN
  IF TG_OP = 'DELETE' THEN r := to_jsonb(OLD); ELSE r := to_jsonb(NEW); END IF;
  IF auth.uid() IS NOT NULL AND public.is_admin() THEN
    INSERT INTO public.admin_activity_log (actor_id, action, entity, entity_id, summary)
    VALUES (auth.uid(), TG_OP, TG_TABLE_NAME, COALESCE(r->>'id', r->>'slug'),
            left(COALESCE(r->>'title', r->>'name', r->>'user_name', r->>'status', ''), 160));
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['properties', 'agents', 'localities', 'inquiries', 'property_visits', 'reviews', 'profiles']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS log_admin_activity ON public.%I', t);
    EXECUTE format('CREATE TRIGGER log_admin_activity AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.log_admin_activity()', t);
  END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 8. ADMIN RPCs  (all verify is_admin() inside)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_list_users()
RETURNS TABLE (
  id UUID, name TEXT, email TEXT, phone TEXT, role TEXT, is_active BOOLEAN, photo TEXT,
  created_at TIMESTAMPTZ, last_sign_in_at TIMESTAMPTZ,
  email_confirmed BOOLEAN, phone_confirmed BOOLEAN,
  inquiry_count BIGINT, saved_count BIGINT, visit_count BIGINT
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT p.id, p.name, p.email, p.phone, p.role, p.is_active, p.photo, p.created_at,
         u.last_sign_in_at,
         (u.email_confirmed_at IS NOT NULL), (u.phone_confirmed_at IS NOT NULL),
         (SELECT count(*) FROM public.inquiries i WHERE i.user_id = p.id::text),
         (SELECT count(*) FROM public.saved_properties s WHERE s.user_id = p.id::text),
         (SELECT count(*) FROM public.property_visits v WHERE v.user_id = p.id::text)
  FROM public.profiles p
  LEFT JOIN auth.users u ON u.id = p.id
  ORDER BY p.created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_user_role(target UUID, new_role TEXT)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;
  IF new_role NOT IN ('buyer', 'seller', 'agent') THEN
    RAISE EXCEPTION 'Only buyer, seller or agent roles can be assigned here. Admins are created from the SQL editor.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = target AND role = 'admin') THEN
    RAISE EXCEPTION 'Administrator roles cannot be changed from the app' USING ERRCODE = '42501';
  END IF;
  UPDATE public.profiles SET role = new_role WHERE id = target;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_user_active(target UUID, active BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;
  IF target = auth.uid() THEN
    RAISE EXCEPTION 'You cannot disable your own account' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = target AND role = 'admin') THEN
    RAISE EXCEPTION 'Administrator accounts cannot be disabled from the app' USING ERRCODE = '42501';
  END IF;
  UPDATE public.profiles SET is_active = active WHERE id = target;
  UPDATE auth.users SET banned_until = CASE WHEN active THEN NULL ELSE 'infinity'::timestamptz END WHERE id = target;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_dashboard_stats()
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE result JSONB;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;
  SELECT jsonb_build_object(
    'properties_total',      (SELECT count(*) FROM public.properties),
    'properties_available',  (SELECT count(*) FROM public.properties WHERE status = 'available' AND publish_status = 'published'),
    'properties_sold',       (SELECT count(*) FROM public.properties WHERE status = 'sold'),
    'properties_rented',     (SELECT count(*) FROM public.properties WHERE status = 'rented'),
    'properties_featured',   (SELECT count(*) FROM public.properties WHERE is_featured),
    'properties_pending',    (SELECT count(*) FROM public.properties WHERE publish_status = 'pending'),
    'users_total',           (SELECT count(*) FROM public.profiles),
    'users_active',          (SELECT count(*) FROM public.profiles p JOIN auth.users u ON u.id = p.id
                              WHERE p.is_active AND u.last_sign_in_at > now() - interval '30 days'),
    'agents_total',          (SELECT count(*) FROM public.agents),
    'inquiries_total',       (SELECT count(*) FROM public.inquiries),
    'inquiries_pending',     (SELECT count(*) FROM public.inquiries WHERE status = 'pending'),
    'visits_scheduled',      (SELECT count(*) FROM public.property_visits WHERE status IN ('pending', 'approved', 'scheduled')),
    'visits_completed',      (SELECT count(*) FROM public.property_visits WHERE status = 'completed'),
    'visits_cancelled',      (SELECT count(*) FROM public.property_visits WHERE status IN ('cancelled', 'rejected')),
    'reviews_pending',       (SELECT count(*) FROM public.reviews WHERE NOT is_approved),
    'inquiries_by_day',      COALESCE((SELECT jsonb_agg(jsonb_build_object('day', d::date, 'count', (SELECT count(*) FROM public.inquiries i WHERE i.created_at::date = d::date)) ORDER BY d)
                              FROM generate_series(current_date - 13, current_date, interval '1 day') d), '[]'::jsonb),
    'users_by_day',          COALESCE((SELECT jsonb_agg(jsonb_build_object('day', d::date, 'count', (SELECT count(*) FROM public.profiles p WHERE p.created_at::date = d::date)) ORDER BY d)
                              FROM generate_series(current_date - 13, current_date, interval '1 day') d), '[]'::jsonb)
  ) INTO result;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_users() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_user_role(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_user_active(UUID, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_dashboard_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_users() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_user_role(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_user_active(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_dashboard_stats() TO authenticated;

-- ------------------------------------------------------------------------------
-- 9. REMOVE EVERY OLD (PERMISSIVE) POLICY, THEN RE-CREATE LEAST-PRIVILEGE ONES
-- ------------------------------------------------------------------------------
DO $$
DECLARE p RECORD;
BEGIN
  FOR p IN
    SELECT schemaname, tablename, policyname FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('profiles','agents','properties','inquiries','property_visits','saved_properties','reviews','localities','notifications','admin_activity_log')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', p.policyname, p.schemaname, p.tablename);
  END LOOP;
END $$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

-- Profiles ---------------------------------------------------------------------
CREATE POLICY profiles_select_own_or_admin ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin());
CREATE POLICY profiles_insert_own ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid() AND role = 'buyer');
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY profiles_update_admin ON public.profiles FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Agents -----------------------------------------------------------------------
CREATE POLICY agents_select_public ON public.agents FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY agents_admin_insert ON public.agents FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY agents_admin_update ON public.agents FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY agents_admin_delete ON public.agents FOR DELETE TO authenticated USING (public.is_admin());

-- Properties -------------------------------------------------------------------
CREATE POLICY properties_select_published ON public.properties FOR SELECT TO anon, authenticated
  USING (publish_status = 'published');
CREATE POLICY properties_select_own_or_admin ON public.properties FOR SELECT TO authenticated
  USING (created_by = auth.uid() OR public.is_admin());
CREATE POLICY properties_insert ON public.properties FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() OR (created_by = auth.uid() AND publish_status = 'pending'));
CREATE POLICY properties_admin_update ON public.properties FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY properties_admin_delete ON public.properties FOR DELETE TO authenticated
  USING (public.is_admin());

-- Inquiries --------------------------------------------------------------------
CREATE POLICY inquiries_insert_own ON public.inquiries FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid()::text OR public.is_admin());
CREATE POLICY inquiries_select_scoped ON public.inquiries FOR SELECT TO authenticated
  USING (user_id = auth.uid()::text OR public.is_admin() OR (agent_id IS NOT NULL AND agent_id = public.current_agent_id()));
CREATE POLICY inquiries_update_scoped ON public.inquiries FOR UPDATE TO authenticated
  USING (public.is_admin() OR (agent_id IS NOT NULL AND agent_id = public.current_agent_id()))
  WITH CHECK (public.is_admin() OR (agent_id IS NOT NULL AND agent_id = public.current_agent_id()));
CREATE POLICY inquiries_admin_delete ON public.inquiries FOR DELETE TO authenticated USING (public.is_admin());

-- Property visits --------------------------------------------------------------
CREATE POLICY visits_insert_own ON public.property_visits FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid()::text OR public.is_admin());
CREATE POLICY visits_select_scoped ON public.property_visits FOR SELECT TO authenticated
  USING (user_id = auth.uid()::text OR public.is_admin() OR (agent_id IS NOT NULL AND agent_id = public.current_agent_id()));
CREATE POLICY visits_update_scoped ON public.property_visits FOR UPDATE TO authenticated
  USING (user_id = auth.uid()::text OR public.is_admin() OR (agent_id IS NOT NULL AND agent_id = public.current_agent_id()))
  WITH CHECK (user_id = auth.uid()::text OR public.is_admin() OR (agent_id IS NOT NULL AND agent_id = public.current_agent_id()));
CREATE POLICY visits_admin_delete ON public.property_visits FOR DELETE TO authenticated USING (public.is_admin());

-- Saved properties -------------------------------------------------------------
CREATE POLICY saved_select_own ON public.saved_properties FOR SELECT TO authenticated USING (user_id = auth.uid()::text);
CREATE POLICY saved_insert_own ON public.saved_properties FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid()::text);
CREATE POLICY saved_delete_own ON public.saved_properties FOR DELETE TO authenticated USING (user_id = auth.uid()::text);

-- Reviews ----------------------------------------------------------------------
CREATE POLICY reviews_select_approved ON public.reviews FOR SELECT TO anon, authenticated USING (is_approved);
CREATE POLICY reviews_select_own_or_admin ON public.reviews FOR SELECT TO authenticated
  USING (user_id = auth.uid()::text OR public.is_admin());
CREATE POLICY reviews_insert_own ON public.reviews FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid()::text OR public.is_admin());
CREATE POLICY reviews_admin_update ON public.reviews FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY reviews_admin_delete ON public.reviews FOR DELETE TO authenticated USING (public.is_admin());

-- Localities -------------------------------------------------------------------
CREATE POLICY localities_select_public ON public.localities FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY localities_admin_insert ON public.localities FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY localities_admin_update ON public.localities FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY localities_admin_delete ON public.localities FOR DELETE TO authenticated USING (public.is_admin());

-- Notifications (written only by SECURITY DEFINER triggers) ---------------------
CREATE POLICY notifications_select_scoped ON public.notifications FOR SELECT TO authenticated
  USING (public.is_admin() OR (agent_id IS NOT NULL AND agent_id = public.current_agent_id()));
CREATE POLICY notifications_update_scoped ON public.notifications FOR UPDATE TO authenticated
  USING (public.is_admin() OR (agent_id IS NOT NULL AND agent_id = public.current_agent_id()))
  WITH CHECK (public.is_admin() OR (agent_id IS NOT NULL AND agent_id = public.current_agent_id()));

-- Audit log (admin read only; written by trigger) --------------------------------
CREATE POLICY activity_select_admin ON public.admin_activity_log FOR SELECT TO authenticated USING (public.is_admin());

-- ------------------------------------------------------------------------------
-- 10. LEAST-PRIVILEGE GRANTS  (replaces the old GRANT ALL ... TO anon)
-- ------------------------------------------------------------------------------
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Anonymous visitors: listing-level columns only. Street address, full gallery,
-- plot details, exact location JSON, owner links, agent phone/email are NOT readable.
GRANT SELECT (
  id, title, description, price, price_formatted, price_unit, listing_type, property_type, category,
  city, locality, lat, lng, bedrooms, bathrooms, area, area_unit, facing, floor, total_floors,
  furnishing, parking, amenities, cover_image, is_verified, is_featured, is_premium, is_new,
  agent_id, status, deposit, available_from, tenant_preference, created_at, updated_at, publish_status
) ON public.properties TO anon;
GRANT SELECT (id, name, photo, is_verified, experience, languages, areas_covered, about, created_at) ON public.agents TO anon;
GRANT SELECT ON public.localities TO anon;
GRANT SELECT (id, property_id, user_name, user_photo, rating, comment, created_at, is_approved) ON public.reviews TO anon;

-- Signed-in users (RLS decides which rows).
GRANT SELECT, INSERT, DELETE ON public.properties TO authenticated;
GRANT UPDATE ON public.properties TO authenticated;
GRANT SELECT ON public.agents TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.agents TO authenticated;
GRANT SELECT, INSERT ON public.profiles TO authenticated;
GRANT UPDATE (name, phone, photo) ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.inquiries TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_visits TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.saved_properties TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.saved_properties_id_seq TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reviews TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.localities TO authenticated;
GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT SELECT ON public.admin_activity_log TO authenticated;

-- Admins need to update role/is_active only through the RPCs above; profile column grant
-- stays (name, phone, photo) — protect_profile_columns trigger is the second line of defence.

-- ------------------------------------------------------------------------------
-- 11. STORAGE: property-images (public read, admin-only write, 5 MB, images only)
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('property-images', 'property-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "Public Access to Property Images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload property images" ON storage.objects;
DROP POLICY IF EXISTS property_images_public_read ON storage.objects;
DROP POLICY IF EXISTS property_images_admin_insert ON storage.objects;
DROP POLICY IF EXISTS property_images_admin_update ON storage.objects;
DROP POLICY IF EXISTS property_images_admin_delete ON storage.objects;
DROP POLICY IF EXISTS property_images_user_submission_insert ON storage.objects;

CREATE POLICY property_images_public_read ON storage.objects FOR SELECT
  USING (bucket_id = 'property-images');
CREATE POLICY property_images_admin_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'property-images' AND public.is_admin());
-- Signed-in users may upload photos for their own listing submissions, only inside their own folder.
CREATE POLICY property_images_user_submission_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'property-images'
    AND (storage.foldername(name))[1] = 'submissions'
    AND (storage.foldername(name))[2] = auth.uid()::text
  );
CREATE POLICY property_images_admin_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'property-images' AND public.is_admin());
CREATE POLICY property_images_admin_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'property-images' AND public.is_admin());

-- ------------------------------------------------------------------------------
-- 12. SEED LOCALITIES (only inserts missing rows; never overwrites admin edits)
-- ------------------------------------------------------------------------------
INSERT INTO public.localities (slug, name, city, description, avg_price, image, highlights) VALUES
  ('korutla-town', 'Korutla Town', 'Korutla', 'The heart of Korutla with bustling commercial streets, temples, schools, and excellent residential neighborhoods.', '₹2,800 / sq.ft', 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800&q=80', ARRAY['Town Center Hub', 'Schools & Colleges', 'Hospital Access', 'Bus Stand Connectivity']::text[]),
  ('dharmapuri', 'Dharmapuri', 'Korutla', 'A neighboring mandal with historic significance, peaceful living, and affordable plots and agricultural land.', '₹1,800 / sq.ft', 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=800&q=80', ARRAY['Godavari River Proximity', 'Temple Town', 'Agricultural Hub', 'NH-63 Access']::text[]),
  ('raikal', 'Raikal', 'Korutla', 'A serene mandal headquarters with developing residential pockets and excellent farm land opportunities.', '₹1,500 / sq.ft', 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800&q=80', ARRAY['Peaceful Living', 'Affordable Plots', 'Farm Land Deals', 'Rural Charm']::text[]),
  ('metpally', 'Metpally', 'Korutla', 'A well-connected town near Korutla with a growing commercial center, government offices, and emerging residential areas.', '₹2,200 / sq.ft', 'https://images.unsplash.com/photo-1613490493576-7fcdde59107f?w=800&q=80', ARRAY['Government Offices', 'Railway Station', 'Commercial Growth', 'Hospital Facilities']::text[]),
  ('jagtial', 'Jagtial', 'Korutla', 'The district headquarters with modern amenities, government institutions, and booming real estate market.', '₹3,200 / sq.ft', 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800&q=80', ARRAY['District HQ', 'Modern Infrastructure', 'Educational Institutions', 'Healthcare Facilities']::text[]),
  ('bejjanki', 'Bejjanki', 'Korutla', 'A growing area with affordable residential plots and excellent potential for long-term property investment.', '₹1,200 / sq.ft', 'https://images.unsplash.com/photo-1560448204771-d5438e01b9b1?w=800&q=80', ARRAY['Affordable Land', 'Agricultural Belt', 'Growing Infrastructure', 'Investment Potential']::text[]),
  ('mallial', 'Mallial', 'Korutla', 'A quiet mandal with scenic landscapes, farm land opportunities, and growing connectivity to Korutla.', '₹1,100 / sq.ft', 'https://images.unsplash.com/photo-1560185127-6ed189bf02f4?w=800&q=80', ARRAY['Scenic Landscapes', 'Farm Land', 'Peaceful Environment', 'Developing Roads']::text[]),
  ('gollapally', 'Gollapally', 'Korutla', 'A village area on the outskirts of Korutla with highly affordable plots and emerging residential developments.', '₹900 / sq.ft', 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=800&q=80', ARRAY['Budget-Friendly', 'Open Land Available', 'Near Korutla Town', 'Village Living']::text[]),
  ('ibrahimpatnam', 'Ibrahimpatnam', 'Korutla', 'A residential area near Korutla with new residential layouts and improving road connectivity.', '₹1,400 / sq.ft', 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&q=80', ARRAY['New Layouts', 'Road Development', 'Proximity to Town', 'Growing Area']::text[]),
  ('laxmipur', 'Laxmipur', 'Korutla', 'A developing village with agricultural land and open plots ideal for investment and future construction.', '₹800 / sq.ft', 'https://images.unsplash.com/photo-1464226184884-fa280b87c399?w=800&q=80', ARRAY['Agricultural Land', 'Open Plots', 'Investment Zone', 'Future Growth Area']::text[]),
  ('velgatoor', 'Velgatoor', 'Korutla', 'Located between Korutla and Jagtial with growing residential interest and affordable housing options.', '₹1,300 / sq.ft', 'https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?w=800&q=80', ARRAY['Strategic Location', 'Affordable Housing', 'Near Highway', 'Emerging Demand']::text[]),
  ('pegadapally', 'Pegadapally', 'Korutla', 'A quiet settlement near Korutla offering open plots and farm land at competitive prices.', '₹750 / sq.ft', 'https://images.unsplash.com/photo-1564013799919-ab11bef89d57?w=800&q=80', ARRAY['Competitive Pricing', 'Farm Lands', 'Growing Connectivity', 'Near National Highway']::text[])

ON CONFLICT (slug) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 13. CREATING THE FIRST ADMINISTRATOR (manual, trusted step — run in SQL editor)
--     1) The person signs in once on the site with Email OTP so a profile exists.
--     2) Then run (replace the address):
--
--        UPDATE public.profiles SET role = 'admin' WHERE email = 'owner@example.com';
--
--     The SQL editor runs without an end-user session, so protect_profile_columns allows it.
-- ------------------------------------------------------------------------------
