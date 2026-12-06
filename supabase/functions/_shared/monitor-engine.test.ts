import {
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  evaluateHttpStatus,
  performSafeHttpCheck,
} from "./monitor-engine.ts";

const publicDns = async (_host: string, type: "A" | "AAAA") =>
  type === "A" ? ["216.24.57.1"] : [];

Deno.test("evaluateHttpStatus defaults to 2xx and 3xx, or respects custom expected codes", () => {
  assertEquals(evaluateHttpStatus(200, []), true);
  assertEquals(evaluateHttpStatus(204, []), true);
  assertEquals(evaluateHttpStatus(301, []), true);
  assertEquals(evaluateHttpStatus(404, []), false);
  assertEquals(evaluateHttpStatus(500, []), false);
  assertEquals(evaluateHttpStatus(200, [201, 204]), false);
  assertEquals(evaluateHttpStatus(201, [201, 204]), true);
});

Deno.test("performSafeHttpCheck returns UP on 200 OK", async () => {
  const mockFetch: typeof fetch = async () =>
    new Response("ok", { status: 200 });

  const result = await performSafeHttpCheck("https://app.onrender.com", [], {
    fetchFn: mockFetch,
    resolveDnsFn: publicDns,
  });

  assertEquals(result.status, "up");
  assertEquals(result.httpStatusCode, 200);
  assertEquals(result.errorMessage, null);
  assertEquals(result.isTimeout, false);
});

Deno.test("performSafeHttpCheck returns DOWN on 404 or 500", async () => {
  const mockFetch: typeof fetch = async () =>
    new Response("not found", { status: 404 });

  const result = await performSafeHttpCheck("https://app.onrender.com", [], {
    fetchFn: mockFetch,
    resolveDnsFn: publicDns,
  });

  assertEquals(result.status, "down");
  assertEquals(result.httpStatusCode, 404);
});

Deno.test("performSafeHttpCheck follows public redirects and blocks SSRF redirects", async () => {
  const ssrfRedirectFetch: typeof fetch = async () =>
    new Response(null, {
      status: 302,
      headers: { Location: "http://169.254.169.254/latest/meta-data/" },
    });

  const blocked = await performSafeHttpCheck("https://app.onrender.com", [], {
    fetchFn: ssrfRedirectFetch,
    resolveDnsFn: publicDns,
  });

  assertEquals(blocked.status, "down");
  assertEquals(
    blocked.errorMessage?.includes("Internal or loopback"),
    true,
  );

  const privateIpRedirectFetch: typeof fetch = async () =>
    new Response(null, {
      status: 302,
      headers: { Location: "http://10.0.0.1/internal" },
    });

  const blockedPrivate = await performSafeHttpCheck("https://app.onrender.com", [], {
    fetchFn: privateIpRedirectFetch,
    resolveDnsFn: publicDns,
  });

  assertEquals(blockedPrivate.status, "down");
  assertEquals(
    blockedPrivate.errorMessage?.includes("Private, loopback, or reserved"),
    true,
  );

  let hop = 0;
  const safeRedirectFetch: typeof fetch = async () => {
    hop++;
    if (hop === 1) {
      return new Response(null, {
        status: 301,
        headers: { Location: "https://app.onrender.com/home" },
      });
    }
    return new Response("healthy", { status: 200 });
  };

  const ok = await performSafeHttpCheck("https://app.onrender.com", [], {
    fetchFn: safeRedirectFetch,
    resolveDnsFn: publicDns,
  });
  assertEquals(ok.status, "up");
  assertEquals(ok.httpStatusCode, 200);
  assertEquals(ok.finalUrl, "https://app.onrender.com/home");
});

Deno.test("performSafeHttpCheck handles timeouts accurately", async () => {
  const slowFetch: typeof fetch = (_input, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        reject(new DOMException("The operation was aborted.", "AbortError"));
      });
    });

  const result = await performSafeHttpCheck("https://slow.onrender.com", [], {
    timeoutMs: 25,
    fetchFn: slowFetch,
    resolveDnsFn: publicDns,
  });

  assertEquals(result.status, "down");
  assertEquals(result.isTimeout, true);
  assertEquals(result.httpStatusCode, null);
});
