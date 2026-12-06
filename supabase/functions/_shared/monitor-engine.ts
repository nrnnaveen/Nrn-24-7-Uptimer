import { type DnsResolver, validateUrlWithDns } from "./ssrf.ts";

export interface HttpCheckOptions {
  timeoutMs?: number;
  maxRedirects?: number;
  maxResponseBytes?: number;
  fetchFn?: typeof fetch;
  resolveDnsFn?: DnsResolver;
}

export interface HttpCheckResult {
  status: "up" | "down";
  httpStatusCode: number | null;
  responseTimeMs: number;
  errorMessage: string | null;
  isTimeout: boolean;
  finalUrl: string;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export function evaluateHttpStatus(
  statusCode: number,
  expectedStatusCodes: number[] = [],
): boolean {
  if (expectedStatusCodes.length > 0) {
    return expectedStatusCodes.includes(statusCode);
  }
  return statusCode >= 200 && statusCode < 400;
}

async function drainLimitedBody(
  response: Response,
  maxBytes: number,
): Promise<void> {
  if (!response.body) return;
  const reader = response.body.getReader();
  let total = 0;
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value?.byteLength ?? 0;
    }
  } catch {
    // Ignore stream read errors during cleanup
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Ignore cancel errors
    }
  }
}

function isTransientNetworkError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes("connection reset") ||
    msg.includes("econnreset") ||
    msg.includes("broken pipe") ||
    msg.includes("connection closed before message completed")
  );
}

function classifyFetchError(error: unknown, timeoutMs: number): {
  message: string;
  isTimeout: boolean;
} {
  if (error instanceof DOMException && error.name === "AbortError") {
    return { message: `Request timed out after ${timeoutMs}ms`, isTimeout: true };
  }
  if (error instanceof Error) {
    if (error.name === "AbortError") {
      return { message: `Request timed out after ${timeoutMs}ms`, isTimeout: true };
    }
    const msg = error.message;
    if (/certificate|tls|ssl/i.test(msg)) {
      return { message: `SSL/TLS error: ${msg}`, isTimeout: false };
    }
    if (/dns|resolve|enotfound|getaddrinfo/i.test(msg)) {
      return { message: `DNS failure: ${msg}`, isTimeout: false };
    }
    return { message: msg.slice(0, 400), isTimeout: false };
  }
  return { message: "Unknown network error", isTimeout: false };
}

async function executeSingleAttempt(
  targetUrl: string,
  expectedStatusCodes: number[],
  timeoutMs: number,
  maxRedirects: number,
  maxResponseBytes: number,
  fetchFn: typeof fetch,
  resolveDnsFn?: DnsResolver,
): Promise<HttpCheckResult> {
  let currentUrl = targetUrl;
  const startTime = performance.now();

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const validation = await validateUrlWithDns(currentUrl, resolveDnsFn);
    if (!validation.ok) {
      return {
        status: "down",
        httpStatusCode: null,
        responseTimeMs: Math.round(performance.now() - startTime),
        errorMessage: validation.error,
        isTimeout: false,
        finalUrl: currentUrl,
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response: Response;
    try {
      response = await fetchFn(validation.url.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "Nrn-24-7-Uptime-Monitor/1.0",
          "Accept": "*/*",
        },
      });
    } catch (err) {
      clearTimeout(timer);
      const classified = classifyFetchError(err, timeoutMs);
      return {
        status: "down",
        httpStatusCode: null,
        responseTimeMs: Math.round(performance.now() - startTime),
        errorMessage: classified.message,
        isTimeout: classified.isTimeout,
        finalUrl: currentUrl,
      };
    }

    clearTimeout(timer);
    await drainLimitedBody(response, maxResponseBytes);

    // If user explicitly expects this redirect status code, accept it immediately
    if (
      REDIRECT_STATUSES.has(response.status) &&
      expectedStatusCodes.includes(response.status)
    ) {
      return {
        status: "up",
        httpStatusCode: response.status,
        responseTimeMs: Math.round(performance.now() - startTime),
        errorMessage: null,
        isTimeout: false,
        finalUrl: currentUrl,
      };
    }

    // Follow redirects safely with SSRF revalidation on each hop
    if (REDIRECT_STATUSES.has(response.status)) {
      const location = response.headers.get("location");
      if (!location) {
        // Redirect without Location header: evaluate status code normally
        const ok = evaluateHttpStatus(response.status, expectedStatusCodes);
        return {
          status: ok ? "up" : "down",
          httpStatusCode: response.status,
          responseTimeMs: Math.round(performance.now() - startTime),
          errorMessage: ok ? null : `HTTP ${response.status}`,
          isTimeout: false,
          finalUrl: currentUrl,
        };
      }

      if (hop === maxRedirects) {
        return {
          status: "down",
          httpStatusCode: response.status,
          responseTimeMs: Math.round(performance.now() - startTime),
          errorMessage: `Too many redirects (exceeded ${maxRedirects})`,
          isTimeout: false,
          finalUrl: currentUrl,
        };
      }

      try {
        currentUrl = new URL(location, validation.url).toString();
      } catch {
        return {
          status: "down",
          httpStatusCode: response.status,
          responseTimeMs: Math.round(performance.now() - startTime),
          errorMessage: "Invalid redirect Location header",
          isTimeout: false,
          finalUrl: currentUrl,
        };
      }
      continue;
    }

    const isUp = evaluateHttpStatus(response.status, expectedStatusCodes);
    return {
      status: isUp ? "up" : "down",
      httpStatusCode: response.status,
      responseTimeMs: Math.round(performance.now() - startTime),
      errorMessage: isUp ? null : `Unexpected HTTP status ${response.status}`,
      isTimeout: false,
      finalUrl: currentUrl,
    };
  }

  return {
    status: "down",
    httpStatusCode: null,
    responseTimeMs: Math.round(performance.now() - startTime),
    errorMessage: `Too many redirects (exceeded ${maxRedirects})`,
    isTimeout: false,
    finalUrl: currentUrl,
  };
}

export async function performSafeHttpCheck(
  targetUrl: string,
  expectedStatusCodes: number[] = [],
  options: HttpCheckOptions = {},
): Promise<HttpCheckResult> {
  const timeoutMs = options.timeoutMs ?? 15000;
  const maxRedirects = options.maxRedirects ?? 5;
  const maxResponseBytes = options.maxResponseBytes ?? 65536;
  const fetchFn = options.fetchFn ?? fetch;
  const resolveDnsFn = options.resolveDnsFn;

  let result = await executeSingleAttempt(
    targetUrl,
    expectedStatusCodes,
    timeoutMs,
    maxRedirects,
    maxResponseBytes,
    fetchFn,
    resolveDnsFn,
  );

  // Single transient retry for abrupt socket resets (never retry timeouts or SSRF blocks)
  if (
    result.status === "down" &&
    !result.isTimeout &&
    result.httpStatusCode === null &&
    result.errorMessage &&
    isTransientNetworkError(new Error(result.errorMessage))
  ) {
    result = await executeSingleAttempt(
      targetUrl,
      expectedStatusCodes,
      timeoutMs,
      maxRedirects,
      maxResponseBytes,
      fetchFn,
      resolveDnsFn,
    );
  }

  return result;
}
