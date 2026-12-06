<div align="center">
  <img src="./docs/banner.jpg" alt="Nrn 24/7 Uptime Banner" width="100%" />

  <br />
  <br />

  <h1>Nrn 24/7 Uptime</h1>
  <p>
    <strong>Lightweight, cloud-native website uptime monitoring &amp; keep-alive platform.</strong><br />
    Keep your deployed apps awake, fast, and continuously monitored — even when your laptop is off.
  </p>

  <p>
    <a href="https://nrn-24-7-uptimer.vercel.app" target="_blank" rel="noopener noreferrer">
      <img src="https://img.shields.io/badge/Live_App-nrn--24--7--uptimer.vercel.app-22C55E?style=for-the-badge&logo=vercel&logoColor=white" alt="Live App" />
    </a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/React-19-2BABC4?style=for-the-badge&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/Supabase-Postgres_%2B_Edge-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
    <img src="https://img.shields.io/badge/Vercel-Frontend-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel" />
  </p>
</div>

---

## Overview

**Nrn 24/7 Uptime** is a modern, developer-focused uptime monitor and keep-alive engine inspired by UptimeRobot and Better Stack.

Many free-tier cloud platforms (such as Render) spin down web services after periods of inactivity, causing 30–50 second cold starts for visitors. **Nrn 24/7 Uptime** solves this by dispatching automated HTTP `GET` checks on a **2-minute, 5-minute, or 10-minute** schedule directly from Supabase Edge Functions — completely independent of your browser.

---

## Key Features

- **True Cloud-Based Monitoring** — Runs 24/7 via a centralized `pg_cron` scheduler and Supabase Edge Functions. Closing the dashboard or shutting down your machine never interrupts checks.
- **Per-Monitor Scheduling** — Each website retains its own interval (`2m`, `5m`, or `10m`) and custom expected HTTP status codes (defaulting to `2xx` and `3xx`).
- **Real-Time Dashboard & Analytics** — Track live operational status, response latency (`ms`), `24h` / `7d` / `30d` uptime percentages, and interactive Recharts visualizations.
- **Paginated Check History & Events** — Inspect every recorded HTTP attempt, response code, latency, timeout, and status transition (`up`, `down`, `recovered`, `paused`, `manual_check`).
- **Instant Manual Checks** — Trigger on-demand server-side checks (`Check Now`) with built-in cooldown protection.
- **Multi-User Isolation** — Full Supabase Authentication with Row Level Security (RLS) so every user only accesses their own monitors, checks, and events.
- **Responsive Dark UI** — Purpose-built dark-navy developer interface that works seamlessly across desktop, tablet, and mobile screens.

---

## Architecture

Instead of spawning separate cron jobs per website or relying on browser timers, **Nrn 24/7 Uptime** uses a single centralized 1-minute scheduler backed by PostgreSQL row-level locking:

```mermaid
flowchart LR
  Cron["Supabase pg_cron (Every 1 min)"] -->|"Vault Secret"| Edge["Edge Function: run-checks"]
  Edge -->|"FOR UPDATE SKIP LOCKED"| DB[("Supabase PostgreSQL")]
  Edge -->|"Safe HTTP GET"| Targets["Deployed Apps (Render, etc.)"]
  Edge -->|"Atomic RPC: record_monitor_check"| DB
  User["Developer Browser"] -->|"Vercel SPA + Auth + RLS"| DB
  User -->|"Manual Check (JWT)"| ManualEdge["Edge Function: check-monitor"]
  ManualEdge -->|"Safe HTTP GET"| Targets
```

1. **Centralized Tick:** `pg_cron` invokes `run-checks` every minute using `pg_net` and a secret stored in Supabase Vault.
2. **Zero Overlapping Checks:** `claim_due_monitors()` atomically claims due monitors with `FOR UPDATE SKIP LOCKED` and a short lease lock (`locked_until`).
3. **Atomic Persistence:** Results, response times, transition events, and the next scheduled `next_check_at` are written transactionally via `record_monitor_check()`.

---

## Security & Reliability

| Protection | Implementation |
| --- | --- |
| **SSRF Defense** | Blocks `localhost`, `.local`, `.internal`, RFC1918/CGNAT/link-local IPv4 & IPv6 ranges, and cloud metadata endpoints (`169.254.169.254`). |
| **DNS & Redirect Validation** | Resolves `A`/`AAAA` records before connecting and re-validates every HTTP redirect hop (up to 5 hops). |
| **Resource Limits** | Enforces request timeouts, restricts non-web ports, and caps response body reads at 64 KB. |
| **Database Isolation** | Strict RLS policies on all tables; `monitor_checks` and `monitor_events` are read-only to clients and written solely by `service_role` RPCs. |

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Radix UI, Lucide Icons, Recharts, Sonner
- **Backend:** Supabase Auth, PostgreSQL, Row Level Security (RLS), Deno Edge Functions, `pg_cron`, `pg_net`, Supabase Vault
- **Testing:** Vitest, Testing Library, Deno Test
- **Hosting:** Vercel (Frontend) + Supabase (Backend & Scheduler)

---

<div align="center">
  <sub>Developed By Naveen · <strong>Nrn 24/7 Uptime</strong></sub>
</div>
