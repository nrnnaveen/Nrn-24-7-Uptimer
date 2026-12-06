import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { performSafeHttpCheck } from "../_shared/monitor-engine.ts";

interface MonitorRow {
  id: string;
  user_id: string;
  name: string;
  url: string;
  interval_minutes: number;
  expected_status_codes: number[] | null;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  const expectedSecret = Deno.env.get("SCHEDULER_SECRET");
  const providedSecret = req.headers.get("x-scheduler-secret") ?? "";

  if (!expectedSecret || !timingSafeEqual(providedSecret, expectedSecret)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(
      JSON.stringify({ error: "Server configuration missing" }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }

  const timeoutMs = Number(Deno.env.get("MONITOR_TIMEOUT_MS") ?? "15000");
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Atomically claim due monitors using FOR UPDATE SKIP LOCKED
  const { data: dueMonitors, error: claimError } = await supabase.rpc(
    "claim_due_monitors",
    { p_limit: 50, p_lock_seconds: 90 },
  );

  if (claimError) {
    console.error("Failed to claim due monitors:", claimError.message);
    return new Response(
      JSON.stringify({ error: "Failed to claim due monitors" }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }

  const monitors = (dueMonitors ?? []) as MonitorRow[];
  if (monitors.length === 0) {
    return new Response(
      JSON.stringify({ processed: 0, succeeded: 0, failed: 0 }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }

  let succeeded = 0;
  let dbErrors = 0;
  const concurrency = 10;

  for (let i = 0; i < monitors.length; i += concurrency) {
    const batch = monitors.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (monitor) => {
        try {
          const result = await performSafeHttpCheck(
            monitor.url,
            monitor.expected_status_codes ?? [],
            { timeoutMs },
          );

          const { error: recordError } = await supabase.rpc(
            "record_monitor_check",
            {
              p_monitor_id: monitor.id,
              p_requested_url: monitor.url,
              p_status: result.status,
              p_http_status_code: result.httpStatusCode,
              p_response_time_ms: result.responseTimeMs,
              p_error_message: result.errorMessage,
              p_is_timeout: result.isTimeout,
              p_is_manual: false,
            },
          );

          if (recordError) {
            dbErrors++;
            console.error(
              `DB record error for monitor ${monitor.id}:`,
              recordError.message,
            );
            await supabase.rpc("release_monitor_lock", {
              p_monitor_id: monitor.id,
              p_backoff_seconds: 60,
            });
            return;
          }

          succeeded++;
        } catch (err) {
          dbErrors++;
          console.error(`Unexpected error checking monitor ${monitor.id}:`, err);
          await supabase.rpc("release_monitor_lock", {
            p_monitor_id: monitor.id,
            p_backoff_seconds: 60,
          });
        }
      }),
    );
  }

  return new Response(
    JSON.stringify({
      processed: monitors.length,
      succeeded,
      dbErrors,
    }),
    {
      status: dbErrors > 0 && succeeded === 0 ? 500 : 200,
      headers: { "Content-Type": "application/json" },
    },
  );
});
