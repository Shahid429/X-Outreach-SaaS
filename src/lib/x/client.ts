import crypto from "node:crypto";

const MAX_RETRIES = 3;

// The longest we'll hold a request open waiting on X. Rate-limit windows run to
// 15 minutes, far past a serverless function's lifetime, so longer waits are
// returned to the caller as a 429 to reschedule instead of being slept through.
const MAX_INLINE_WAIT_MS = 15_000;

// Best-effort, in-process record of exhausted windows, keyed by account and
// endpoint because X limits each separately. NOT authoritative across instances.
const exhaustedUntil = new Map<string, number>();

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function limitKey(url: string, init: RequestInit): string {
  const path = new URL(url).pathname
    .replace(/\/by\/username\/[^/]+/, "/by/username/:username")
    .replace(/\/\d+(-\d+)?(?=\/|$)/g, "/:id");
  const account = crypto
    .createHash("sha256")
    .update(new Headers(init.headers).get("authorization") ?? "")
    .digest("base64url")
    .slice(0, 16);
  return `${init.method ?? "GET"} ${path} ${account}`;
}

/**
 * Fetch wrapper for calls to api.x.com that:
 *  - holds back requests to an endpoint whose window is known to be used up
 *  - retries 429/5xx responses with capped exponential backoff (honoring
 *    Retry-After), as long as the wait is short
 *  - returns a 429 with Retry-After when the wait would be long, without
 *    calling X, so callers can reschedule
 *
 * Only use this for requests that are safe to retry after a definite HTTP error
 * response (not network-level exceptions) - e.g. NOT for one-time-use OAuth code
 * exchanges, where a retry after an ambiguous failure could double-consume the code.
 */
export async function xApiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const key = limitKey(url, init);

  for (let attempt = 0; ; attempt++) {
    const waitMs = (exhaustedUntil.get(key) ?? 0) - Date.now();
    if (waitMs > MAX_INLINE_WAIT_MS) {
      return new Response(null, { status: 429, headers: { "retry-after": String(Math.ceil(waitMs / 1000)) } });
    }
    if (waitMs > 0) {
      await sleep(waitMs);
    } else {
      exhaustedUntil.delete(key);
    }

    const response = await fetch(url, init);

    const remaining = response.headers.get("x-rate-limit-remaining");
    const reset = response.headers.get("x-rate-limit-reset");
    if (remaining !== null && reset !== null && Number(remaining) <= 0) {
      exhaustedUntil.set(key, Number(reset) * 1000);
    }

    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable || attempt >= MAX_RETRIES) {
      return response;
    }

    const retryAfterMs = Number(response.headers.get("retry-after")) * 1000;
    const backoffMs = retryAfterMs > 0 ? retryAfterMs : Math.min(2 ** attempt * 500, 8000);
    if (backoffMs > MAX_INLINE_WAIT_MS) {
      return response;
    }
    await sleep(backoffMs);
  }
}
