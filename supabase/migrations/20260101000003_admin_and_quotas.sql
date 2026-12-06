-- Nrn 24/7 Uptime: Per-user monitor quotas, user restriction, and Admin Hub RPCs

-- 1. Add admin, restriction, and quota columns to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_blocked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS max_monitors integer NOT NULL DEFAULT 5 CHECK (max_monitors BETWEEN 0 AND 100);

-- Grant admin role to owner account
UPDATE public.profiles
SET is_admin = true, max_monitors = 25
WHERE lower(email) = 'ffnrnindian@gmail.com';

-- Ensure future signups with owner email also get admin if recreated
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, is_admin, max_monitors)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    lower(COALESCE(NEW.email, '')) = 'ffnrnindian@gmail.com',
    CASE WHEN lower(COALESCE(NEW.email, '')) = 'ffnrnindian@gmail.com' THEN 25 ELSE 5 END
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- 2. Update enforce_monitor_limit() to respect per-user max_monitors and is_blocked
CREATE OR REPLACE FUNCTION public.enforce_monitor_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
  v_max integer;
  v_blocked boolean;
BEGIN
  SELECT max_monitors, is_blocked
  INTO v_max, v_blocked
  FROM public.profiles
  WHERE id = NEW.user_id;

  IF COALESCE(v_blocked, false) THEN
    RAISE EXCEPTION 'Your account has been restricted by an administrator.'
      USING ERRCODE = 'check_violation';
  END IF;

  v_max := COALESCE(v_max, 5);

  SELECT count(*) INTO v_count
  FROM public.monitors
  WHERE user_id = NEW.user_id;

  IF v_count >= v_max THEN
    RAISE EXCEPTION 'Monitor limit reached (your plan allows up to % monitors).', v_max
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

-- 3. Update claim_due_monitors() so restricted users' monitors are skipped
CREATE OR REPLACE FUNCTION public.claim_due_monitors(
  p_limit integer DEFAULT 50,
  p_lock_seconds integer DEFAULT 90
)
RETURNS SETOF public.monitors
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH due AS (
    SELECT m.id
    FROM public.monitors m
    JOIN public.profiles p ON p.id = m.user_id
    WHERE m.is_active = true
      AND m.status <> 'paused'
      AND p.is_blocked = false
      AND m.next_check_at <= now()
      AND (m.locked_until IS NULL OR m.locked_until < now())
    ORDER BY m.next_check_at ASC
    LIMIT GREATEST(1, LEAST(p_limit, 200))
    FOR UPDATE OF m SKIP LOCKED
  )
  UPDATE public.monitors m
  SET locked_until = now() + make_interval(secs => GREATEST(15, LEAST(p_lock_seconds, 300)))
  FROM due
  WHERE m.id = due.id
  RETURNING m.*;
END;
$$;

-- 4. Admin-only RPC: list all users with monitor counts
CREATE OR REPLACE FUNCTION public.admin_list_users()
RETURNS TABLE (
  id uuid,
  email text,
  is_admin boolean,
  is_blocked boolean,
  max_monitors integer,
  monitor_count bigint,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid() AND profiles.is_admin = true
  ) THEN
    RAISE EXCEPTION 'Forbidden: Admin access required.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.email,
    p.is_admin,
    p.is_blocked,
    p.max_monitors,
    count(m.id) AS monitor_count,
    p.created_at
  FROM public.profiles p
  LEFT JOIN public.monitors m ON m.user_id = p.id
  GROUP BY p.id, p.email, p.is_admin, p.is_blocked, p.max_monitors, p.created_at
  ORDER BY p.created_at DESC;
END;
$$;

-- 5. Admin-only RPC: update user restriction status and monitor quota
CREATE OR REPLACE FUNCTION public.admin_update_user(
  p_target_user_id uuid,
  p_is_blocked boolean,
  p_max_monitors integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_is_admin boolean;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid() AND profiles.is_admin = true
  ) THEN
    RAISE EXCEPTION 'Forbidden: Admin access required.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_max_monitors < 0 OR p_max_monitors > 100 THEN
    RAISE EXCEPTION 'max_monitors must be between 0 and 100.';
  END IF;

  SELECT is_admin INTO v_target_is_admin
  FROM public.profiles
  WHERE id = p_target_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found.';
  END IF;

  IF v_target_is_admin AND p_is_blocked THEN
    RAISE EXCEPTION 'Cannot restrict an admin account.';
  END IF;

  UPDATE public.profiles
  SET
    is_blocked = p_is_blocked,
    max_monitors = p_max_monitors
  WHERE id = p_target_user_id;

  -- If restricting user, pause their active monitors
  IF p_is_blocked THEN
    UPDATE public.monitors
    SET is_active = false, status = 'paused'
    WHERE user_id = p_target_user_id AND is_active = true;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_users() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_users() TO authenticated;

REVOKE ALL ON FUNCTION public.admin_update_user(uuid, boolean, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_user(uuid, boolean, integer) TO authenticated;
