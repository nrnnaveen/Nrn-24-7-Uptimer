-- Nrn 24/7 Uptime Initial Schema Migration
-- Creates profiles, monitors, monitor_checks, monitor_events, indexes, constraints, and RLS policies.

-- 1. Profiles table
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  default_interval_minutes integer NOT NULL DEFAULT 5 CHECK (default_interval_minutes IN (2, 5, 10)),
  timezone text NOT NULL DEFAULT 'UTC',
  auto_refresh_seconds integer NOT NULL DEFAULT 30 CHECK (auto_refresh_seconds IN (0, 15, 30, 60)),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Automatically update updated_at timestamps
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Automatically create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email)
  VALUES (NEW.id, COALESCE(NEW.email, ''))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 2. Monitors table
CREATE TABLE IF NOT EXISTS public.monitors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 100),
  url text NOT NULL CHECK (url ~* '^https?://.+' AND char_length(url) <= 2048),
  description text CHECK (description IS NULL OR char_length(description) <= 500),
  interval_minutes integer NOT NULL CHECK (interval_minutes IN (2, 5, 10)),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'up', 'down', 'paused')),
  is_active boolean NOT NULL DEFAULT true,
  expected_status_codes integer[] NOT NULL DEFAULT '{}',
  last_http_status integer,
  last_response_time_ms integer CHECK (last_response_time_ms IS NULL OR last_response_time_ms >= 0),
  last_error_message text,
  last_checked_at timestamptz,
  last_success_at timestamptz,
  last_failure_at timestamptz,
  next_check_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz,
  last_manual_check_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_monitors_updated_at
  BEFORE UPDATE ON public.monitors
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Enforce reasonable per-user monitor limit (25 monitors)
CREATE OR REPLACE FUNCTION public.enforce_monitor_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count
  FROM public.monitors
  WHERE user_id = NEW.user_id;

  IF v_count >= 25 THEN
    RAISE EXCEPTION 'Monitor limit reached (maximum 25 monitors per account).'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enforce_monitor_limit
  BEFORE INSERT ON public.monitors
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_monitor_limit();

-- 3. Monitor checks history table
CREATE TABLE IF NOT EXISTS public.monitor_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  monitor_id uuid NOT NULL REFERENCES public.monitors(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  requested_url text NOT NULL,
  status text NOT NULL CHECK (status IN ('up', 'down')),
  http_status_code integer,
  response_time_ms integer NOT NULL CHECK (response_time_ms >= 0),
  error_message text,
  is_timeout boolean NOT NULL DEFAULT false,
  is_manual boolean NOT NULL DEFAULT false,
  checked_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Monitor events table
CREATE TABLE IF NOT EXISTS public.monitor_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  monitor_id uuid NOT NULL REFERENCES public.monitors(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (
    event_type IN ('created', 'up', 'down', 'recovered', 'paused', 'resumed', 'updated', 'manual_check')
  ),
  description text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Indexes for efficient querying and scheduling
CREATE INDEX IF NOT EXISTS idx_monitors_due
  ON public.monitors (next_check_at ASC)
  WHERE is_active = true AND status <> 'paused';

CREATE INDEX IF NOT EXISTS idx_monitors_user_created
  ON public.monitors (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_monitor_checks_monitor_checked
  ON public.monitor_checks (monitor_id, checked_at DESC);

CREATE INDEX IF NOT EXISTS idx_monitor_checks_user_checked
  ON public.monitor_checks (user_id, checked_at DESC);

CREATE INDEX IF NOT EXISTS idx_monitor_checks_user_status_checked
  ON public.monitor_checks (user_id, status, checked_at DESC);

CREATE INDEX IF NOT EXISTS idx_monitor_events_monitor_created
  ON public.monitor_events (monitor_id, created_at DESC);

-- 6. Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monitor_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monitor_events ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Monitors policies
CREATE POLICY "Users can view own monitors"
  ON public.monitors FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own monitors"
  ON public.monitors FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own monitors"
  ON public.monitors FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own monitors"
  ON public.monitors FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Monitor checks policies (read-only for authenticated users; writes only via service_role)
CREATE POLICY "Users can view own monitor checks"
  ON public.monitor_checks FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Monitor events policies (read-only for authenticated users; writes via triggers & service_role)
CREATE POLICY "Users can view own monitor events"
  ON public.monitor_events FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 7. Explicit table & schema grants for authenticated and service_role
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.monitors TO authenticated;
GRANT SELECT ON public.monitor_checks TO authenticated;
GRANT SELECT ON public.monitor_events TO authenticated;
GRANT ALL ON public.profiles, public.monitors, public.monitor_checks, public.monitor_events TO service_role;
