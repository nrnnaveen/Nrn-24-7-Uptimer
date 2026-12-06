-- Nrn 24/7 Uptime Supabase Cron Setup
-- Run this in the Supabase SQL Editor after deploying the `run-checks` Edge Function.
-- Replace YOUR_PROJECT_REF and YOUR_SCHEDULER_SECRET with your actual values.

-- 1. Enable required extensions
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- 2. Store secrets in Supabase Vault (recommended over hardcoding in cron SQL)
-- If updating an existing secret, delete it from vault.secrets first.
SELECT vault.create_secret('https://YOUR_PROJECT_REF.supabase.co', 'nrn_uptime_supabase_url');
SELECT vault.create_secret('YOUR_SCHEDULER_SECRET', 'nrn_uptime_scheduler_secret');

-- 3. Remove any previous Nrn 24/7 Uptime cron job with the same name
SELECT cron.unschedule('nrn-24-7-uptime-run-checks-every-minute')
WHERE EXISTS (
  SELECT 1 FROM cron.job WHERE jobname = 'nrn-24-7-uptime-run-checks-every-minute'
);

-- 4. Schedule centralized monitoring every minute (* * * * *)
SELECT cron.schedule(
  'nrn-24-7-uptime-run-checks-every-minute',
  '* * * * *',
  $$
  SELECT
    net.http_post(
      url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'nrn_uptime_supabase_url') || '/functions/v1/run-checks',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-scheduler-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'nrn_uptime_scheduler_secret')
      ),
      body := jsonb_build_object('source', 'pg_cron', 'triggered_at', now())
    ) AS request_id;
  $$
);

-- 5. Verify scheduled job
-- SELECT * FROM cron.job WHERE jobname = 'nrn-24-7-uptime-run-checks-every-minute';
-- SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 10;
