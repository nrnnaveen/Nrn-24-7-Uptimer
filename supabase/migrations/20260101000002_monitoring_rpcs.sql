-- Nrn 24/7 Uptime Monitoring Engine RPCs & Lifecycle Triggers

-- 1. Automatically log monitor lifecycle events (created, paused, resumed, updated)
CREATE OR REPLACE FUNCTION public.log_monitor_lifecycle_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.monitor_events (monitor_id, user_id, event_type, description)
    VALUES (
      NEW.id,
      NEW.user_id,
      'created',
      format('Monitor "%s" created (%s every %s min).', NEW.name, NEW.url, NEW.interval_minutes)
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.is_active = true AND NEW.is_active = false THEN
      INSERT INTO public.monitor_events (monitor_id, user_id, event_type, description)
      VALUES (NEW.id, NEW.user_id, 'paused', 'Monitoring paused by user.');
    ELSIF OLD.is_active = false AND NEW.is_active = true THEN
      INSERT INTO public.monitor_events (monitor_id, user_id, event_type, description)
      VALUES (NEW.id, NEW.user_id, 'resumed', 'Monitoring resumed by user.');
    ELSIF OLD.name IS DISTINCT FROM NEW.name
       OR OLD.url IS DISTINCT FROM NEW.url
       OR OLD.interval_minutes IS DISTINCT FROM NEW.interval_minutes
       OR OLD.expected_status_codes IS DISTINCT FROM NEW.expected_status_codes THEN
      INSERT INTO public.monitor_events (monitor_id, user_id, event_type, description)
      VALUES (
        NEW.id,
        NEW.user_id,
        'updated',
        format('Monitor configuration updated (interval: %s min).', NEW.interval_minutes)
      );
    END IF;
    RETURN NEW;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_monitor_lifecycle_event ON public.monitors;
CREATE TRIGGER trg_monitor_lifecycle_event
  AFTER INSERT OR UPDATE ON public.monitors
  FOR EACH ROW
  EXECUTE FUNCTION public.log_monitor_lifecycle_event();

-- 2. Atomically claim due monitors with SKIP LOCKED to prevent duplicate/overlapping checks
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
    WHERE m.is_active = true
      AND m.status <> 'paused'
      AND m.next_check_at <= now()
      AND (m.locked_until IS NULL OR m.locked_until < now())
    ORDER BY m.next_check_at ASC
    LIMIT GREATEST(1, LEAST(p_limit, 200))
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.monitors m
  SET locked_until = now() + make_interval(secs => GREATEST(15, LEAST(p_lock_seconds, 300)))
  FROM due
  WHERE m.id = due.id
  RETURNING m.*;
END;
$$;

-- 3. Atomically record a check result, update monitor status/next_check_at, and log transitions
CREATE OR REPLACE FUNCTION public.record_monitor_check(
  p_monitor_id uuid,
  p_requested_url text,
  p_status text,
  p_http_status_code integer,
  p_response_time_ms integer,
  p_error_message text,
  p_is_timeout boolean DEFAULT false,
  p_is_manual boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_monitor public.monitors%ROWTYPE;
  v_check_id uuid;
  v_now timestamptz := now();
  v_next_check timestamptz;
  v_new_status text;
  v_event_type text;
  v_event_desc text;
BEGIN
  IF p_status NOT IN ('up', 'down') THEN
    RAISE EXCEPTION 'Invalid check status: %', p_status;
  END IF;

  -- Lock the monitor row to ensure consistent state transition
  SELECT * INTO v_monitor
  FROM public.monitors
  WHERE id = p_monitor_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('recorded', false, 'reason', 'monitor_not_found');
  END IF;

  -- Insert check history record
  INSERT INTO public.monitor_checks (
    monitor_id,
    user_id,
    requested_url,
    status,
    http_status_code,
    response_time_ms,
    error_message,
    is_timeout,
    is_manual,
    checked_at
  )
  VALUES (
    v_monitor.id,
    v_monitor.user_id,
    p_requested_url,
    p_status,
    p_http_status_code,
    GREATEST(0, p_response_time_ms),
    p_error_message,
    p_is_timeout,
    p_is_manual,
    v_now
  )
  RETURNING id INTO v_check_id;

  -- Preserve paused status if the user paused the monitor while check was in-flight
  IF v_monitor.is_active = false OR v_monitor.status = 'paused' THEN
    v_new_status := 'paused';
    v_next_check := v_monitor.next_check_at;
  ELSE
    v_new_status := p_status;
    v_next_check := v_now + make_interval(mins => v_monitor.interval_minutes);
  END IF;

  UPDATE public.monitors
  SET
    status = v_new_status,
    last_http_status = p_http_status_code,
    last_response_time_ms = GREATEST(0, p_response_time_ms),
    last_error_message = CASE WHEN p_status = 'down' THEN p_error_message ELSE NULL END,
    last_checked_at = v_now,
    last_success_at = CASE WHEN p_status = 'up' THEN v_now ELSE last_success_at END,
    last_failure_at = CASE WHEN p_status = 'down' THEN v_now ELSE last_failure_at END,
    next_check_at = v_next_check,
    locked_until = NULL,
    last_manual_check_at = CASE WHEN p_is_manual THEN v_now ELSE last_manual_check_at END
  WHERE id = v_monitor.id;

  -- Record status transition or manual check event
  IF v_monitor.status = 'pending' AND p_status = 'up' THEN
    v_event_type := 'up';
    v_event_desc := format('Initial check succeeded (HTTP %s in %s ms).', COALESCE(p_http_status_code::text, 'N/A'), p_response_time_ms);
  ELSIF v_monitor.status = 'pending' AND p_status = 'down' THEN
    v_event_type := 'down';
    v_event_desc := format('Initial check failed: %s', COALESCE(p_error_message, 'Unknown error'));
  ELSIF v_monitor.status = 'up' AND p_status = 'down' THEN
    v_event_type := 'down';
    v_event_desc := format('Monitor went DOWN: %s', COALESCE(p_error_message, 'Unexpected response'));
  ELSIF v_monitor.status = 'down' AND p_status = 'up' THEN
    v_event_type := 'recovered';
    v_event_desc := format('Monitor RECOVERED (HTTP %s in %s ms).', COALESCE(p_http_status_code::text, 'N/A'), p_response_time_ms);
  ELSIF p_is_manual THEN
    v_event_type := 'manual_check';
    v_event_desc := format('Manual check completed: %s (HTTP %s, %s ms).', upper(p_status), COALESCE(p_http_status_code::text, 'N/A'), p_response_time_ms);
  END IF;

  IF v_event_type IS NOT NULL THEN
    INSERT INTO public.monitor_events (monitor_id, user_id, event_type, description)
    VALUES (v_monitor.id, v_monitor.user_id, v_event_type, v_event_desc);
  END IF;

  RETURN jsonb_build_object(
    'recorded', true,
    'check_id', v_check_id,
    'status', v_new_status,
    'next_check_at', v_next_check
  );
END;
$$;

-- 4. Release lock safely on unexpected engine error without tight retry loops
CREATE OR REPLACE FUNCTION public.release_monitor_lock(
  p_monitor_id uuid,
  p_backoff_seconds integer DEFAULT 60
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.monitors
  SET
    locked_until = NULL,
    next_check_at = GREATEST(next_check_at, now() + make_interval(secs => GREATEST(30, p_backoff_seconds)))
  WHERE id = p_monitor_id;
END;
$$;

-- Restrict RPC execution to service_role only
REVOKE ALL ON FUNCTION public.claim_due_monitors(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_due_monitors(integer, integer) TO service_role;

REVOKE ALL ON FUNCTION public.record_monitor_check(uuid, text, text, integer, integer, text, boolean, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_monitor_check(uuid, text, text, integer, integer, text, boolean, boolean) TO service_role;

REVOKE ALL ON FUNCTION public.release_monitor_lock(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_monitor_lock(uuid, integer) TO service_role;
