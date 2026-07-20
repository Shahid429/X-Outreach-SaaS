const MAX_RETRIES = 3;

// Best-effort, in-process pacing hint derived from X's rate-limit headers. This is
// NOT authoritative across serverless instances (each has its own memory), but it
// helps a single warm instance avoid hammering an endpoint it just got throttled on.
let rateLimitResetAtMs = 0;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Fetch wrapper for calls to api.x.com that:
 *  - paces requests when a prior response indicated we're near/at the rate limit
 *    (via the x-rate-limit-remaining / x-rate-limit-reset response headers)
 *  - retries 429/5xx responses with capped exponential backoff (honoring a
 *    Retry-After header when X provides one)
 *
 * Only use this for requests that are safe to retry after a definite HTTP error
 * response (not network-level exceptions) - e.g. NOT for one-time-use OAuth code
 * exchanges, where a retry after an ambiguous failure could double-consume the code.
 */
export async function xApiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  let lastResponse: Response | null = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const now = Date.now();
    if (rateLimitResetAtMs > now) {
      await sleep(rateLimitResetAtMs - now);
    }

    const response = await fetch(url, init);
    lastResponse = response;

    const remaining = response.headers.get("x-rate-limit-remaining");
    const reset = response.headers.get("x-rate-limit-reset");
    if (remaining !== null && reset !== null && Number(remaining) <= 1) {
      rateLimitResetAtMs = Number(reset) * 1000;
    }

    if ((response.status === 429 || response.status >= 500) && attempt < MAX_RETRIES) {
      const retryAfterHeader = response.headers.get("retry-after");
      const backoffMs = Math.min(2 ** attempt * 500, 8000);
      const waitMs = retryAfterHeader ? Number(retryAfterHeader) * 1000 : backoffMs;
      await sleep(waitMs);
      continue;
    }

    return response;
  }

  return lastResponse as Response;
}
