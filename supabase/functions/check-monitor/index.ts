import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { performSafeHttpCheck } from "../_shared/monitor-engine.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");

  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    return new Response(
      JSON.stringify({ error: "Server configuration missing" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Missing Authorization header" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Verify user JWT with anon client
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let body: { monitorId?: string };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const monitorId = body.monitorId?.trim();
  if (!monitorId) {
    return new Response(JSON.stringify({ error: "monitorId is required" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Verify ownership
  const { data: monitor, error: fetchError } = await adminClient
    .from("monitors")
    .select("id, user_id, url, expected_status_codes, last_manual_check_at")
    .eq("id", monitorId)
    .eq("user_id", user.id)
    .single();

  if (fetchError || !monitor) {
    return new Response(JSON.stringify({ error: "Monitor not found" }), {
      status: 404,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Manual check cooldown rate limit
  const cooldownSeconds = Number(
    Deno.env.get("MANUAL_CHECK_COOLDOWN_SECONDS") ?? "15",
  );
  if (monitor.last_manual_check_at) {
    const elapsedMs =
      Date.now() - new Date(monitor.last_manual_check_at).getTime();
    if (elapsedMs < cooldownSeconds * 1000) {
      const waitSec = Math.ceil((cooldownSeconds * 1000 - elapsedMs) / 1000);
      return new Response(
        JSON.stringify({
          error: `Please wait ${waitSec}s before running another manual check.`,
        }),
        {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }
  }

  const timeoutMs = Number(Deno.env.get("MONITOR_TIMEOUT_MS") ?? "15000");
  const result = await performSafeHttpCheck(
    monitor.url,
    monitor.expected_status_codes ?? [],
    { timeoutMs },
  );

  const { data: recorded, error: recordError } = await adminClient.rpc(
    "record_monitor_check",
    {
      p_monitor_id: monitor.id,
      p_requested_url: monitor.url,
      p_status: result.status,
      p_http_status_code: result.httpStatusCode,
      p_response_time_ms: result.responseTimeMs,
      p_error_message: result.errorMessage,
      p_is_timeout: result.isTimeout,
      p_is_manual: true,
    },
  );

  if (recordError) {
    return new Response(
      JSON.stringify({ error: "Failed to persist check result" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  return new Response(
    JSON.stringify({
      ...result,
      recorded,
    }),
    {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    },
  );
});
