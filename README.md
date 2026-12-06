# Nrn 24/7 Uptime — Website Uptime Monitoring & Keep-Alive Platform

Nrn 24/7 Uptime is a lightweight, production-ready website uptime monitoring and keep-alive SaaS platform built with **React, TypeScript, Vite, Tailwind CSS, Recharts, and Supabase** (Auth, PostgreSQL, RLS, Edge Functions, Vault, and `pg_cron`).

It is designed for developers who want to register deployed web applications (such as Render free-tier services), check them automatically every **2, 5, or 10 minutes** from the cloud, and keep them responsive even when their laptop is closed.

---

## Architecture

- **Frontend (Vercel):** React 19 + TypeScript + Vite + Tailwind CSS + Recharts. Communicates with Supabase Auth, PostgreSQL (via Row Level Security), and the `check-monitor` Edge Function. Never runs monitoring intervals in the browser.
- **Database (Supabase PostgreSQL):**
  - `profiles`: User preferences (default interval, timezone, UI auto-refresh).
  - `monitors`: Registered endpoints, intervals (`2`, `5`, `10` min), status (`pending`, `up`, `down`, `paused`), `next_check_at`, and `locked_until`.
  - `monitor_checks`: Immutable check history (status, HTTP code, response time in ms, error message, timeout flag). Read-only for clients; written exclusively by `service_role` RPCs.
  - `monitor_events`: Lifecycle and state-transition audit log (`created`, `up`, `down`, `recovered`, `paused`, `resumed`, `updated`, `manual_check`).
- **Centralized Scheduler (`pg_cron` + `pg_net` + Vault):**
  - One cron job runs every minute (`* * * * *`) and invokes the `run-checks` Edge Function with a secret stored in Supabase Vault.
  - `claim_due_monitors()` uses `FOR UPDATE SKIP LOCKED` to atomically claim due monitors and prevent duplicate/overlapping executions.
  - Each monitor retains its own `interval_minutes` and `next_check_at`.
- **SSRF & Security Protections:**
  - Only `http:` and `https:` URLs on standard web ports (`80`, `443`, `8080`, `8443`) are allowed.
  - Blocks `localhost`, `.local`, `.internal`, private RFC1918/CGNAT/link-local IPv4 & IPv6 ranges, and cloud metadata endpoints (`169.254.169.254`, `metadata.google.internal`).
  - Performs DNS resolution checks (`A` & `AAAA`) before connecting and re-validates every HTTP redirect hop (max 5 redirects).
  - Enforces request timeouts (default 15s) and drains response bodies up to a 64KB cap.

---

## Environment Variables

Copy `.env.example` to `.env` for local frontend development:

| Variable | Where | Description |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Frontend (Vercel / `.env`) | Your Supabase project URL (`https://<ref>.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | Frontend (Vercel / `.env`) | Your Supabase public anon key |
| `SCHEDULER_SECRET` | Supabase Edge Function Secret & Vault | Long random secret authenticating `pg_cron` calls to `run-checks` |
| `MONITOR_TIMEOUT_MS` | Supabase Edge Function Secret (optional) | HTTP check timeout in ms (default: `15000`) |
| `MANUAL_CHECK_COOLDOWN_SECONDS` | Supabase Edge Function Secret (optional) | Cooldown between manual checks per monitor (default: `15`) |

> **Security:** Never expose `SUPABASE_SERVICE_ROLE_KEY` or `SCHEDULER_SECRET` in frontend code or `VITE_*` variables.

---

## Local Development

```bash
npm install
cp .env.example .env
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env
npm run dev
```

### Running Checks & Tests

```bash
# TypeScript check
npm run typecheck

# ESLint
npm run lint

# Frontend unit tests (Vitest)
npm test

# Edge Function & SSRF unit tests (Deno)
deno test --allow-net supabase/functions/_shared/

# Production build
npm run build
```

---

## Supabase Setup (Backend, Database & Cron)

1. **Create a Supabase Project** at [supabase.com](https://supabase.com).
2. **Link the Supabase CLI** (or apply migrations via the SQL Editor):
   ```bash
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase db push
   ```
   This applies:
   - `supabase/migrations/20260101000001_initial_schema.sql`
   - `supabase/migrations/20260101000002_monitoring_rpcs.sql`
3. **Generate & Set Edge Function Secrets:**
   ```bash
   # Example secret generation: openssl rand -hex 32
   supabase secrets set SCHEDULER_SECRET="YOUR_GENERATED_HEX_SECRET"
   supabase secrets set MONITOR_TIMEOUT_MS="15000"
   supabase secrets set MANUAL_CHECK_COOLDOWN_SECONDS="15"
   ```
4. **Deploy Edge Functions:**
   ```bash
   supabase functions deploy run-checks --no-verify-jwt
   supabase functions deploy check-monitor
   ```
5. **Configure Supabase Vault & Cron:**
   - Open the **Supabase SQL Editor** in your dashboard.
   - Open `supabase/cron_setup.sql`, replace `YOUR_PROJECT_REF` and `YOUR_SCHEDULER_SECRET` with your actual values, and execute it.
   - This enables `pg_cron` and `pg_net`, stores your URL and secret in `vault.secrets`, and schedules `nrn-24-7-uptime-run-checks-every-minute` (`* * * * *`).

---

## Vercel Deployment (Frontend)

1. Push this repository to **GitHub**.
2. Go to [vercel.com](https://vercel.com), click **Add New Project**, and import your GitHub repository.
3. Vercel will detect Vite automatically (`vercel.json` is included for SPA rewrites and security headers).
4. Add Environment Variables in Vercel Project Settings:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. Click **Deploy**.
6. In **Supabase Dashboard → Authentication → URL Configuration**, add your Vercel production URL (e.g., `https://nrn-24-7-uptime.vercel.app`) to **Site URL** and **Redirect URLs** so signup confirmations and password resets redirect properly.

---

## Verifying Background Monitoring (With Browser Closed)

1. Sign in to your deployed Nrn 24/7 Uptime app and add a monitor (e.g. a Render app URL) with a **2-minute** interval.
2. Close the browser tab completely (or shut down your laptop).
3. Wait 3–5 minutes, then reopen Nrn 24/7 Uptime and open the monitor's **Details** or **Monitoring History** page.
4. You will see new check records populated automatically by `pg_cron` → `run-checks` with UTC timestamps displayed in your local timezone.
5. You can also verify execution in Supabase SQL Editor:
   ```sql
   SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 10;
   ```
