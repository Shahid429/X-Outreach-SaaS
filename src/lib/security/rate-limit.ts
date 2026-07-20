import { getAdminClient } from "../db/admin";
import { createLogger } from "../logging/logger";

const log = createLogger("rate-limit");

export type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds?: number;
};

/**
 * Fixed-window rate limiter backed by the `rate_limit_hits` table and the
 * `rate_limit_hit()` Postgres function (atomic upsert-and-increment, so
 * concurrent serverless invocations can't race past the limit).
 */
export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const admin = getAdminClient();
  const windowMs = windowSeconds * 1000;
  const windowStartMs = Math.floor(Date.now() / windowMs) * windowMs;
  const windowStart = new Date(windowStartMs).toISOString();

  const { data, error } = await admin.rpc("rate_limit_hit", {
    p_key: key,
    p_window_start: windowStart,
  });

  if (error) {
    // Fail open: a broken rate limiter should not take the whole app down.
    log.error("Check failed, failing open", { error: error.message });
    return { allowed: true };
  }

  const count = data as number;
  if (count > limit) {
    const retryAfterSeconds = Math.max(1, Math.ceil((windowStartMs + windowMs - Date.now()) / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  return { allowed: true };
}

/**
 * Convenience wrapper for route handlers: returns a ready-to-return 429 Response
 * when the limit is exceeded, or `null` when the caller should proceed.
 */
export async function rateLimitResponse(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<Response | null> {
  const result = await checkRateLimit(key, limit, windowSeconds);
  if (result.allowed) {
    return null;
  }

  return Response.json(
    { error: `Rate limit exceeded. Try again in ${result.retryAfterSeconds}s.` },
    { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds) } },
  );
}

/** Best-effort client IP extraction for routes reached before a user is known (OAuth start/callback). */
export function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    return forwardedFor.split(",")[0].trim();
  }
  return request.headers.get("x-real-ip") ?? "unknown";
}

/** Named limits shared across routes so the numbers live in one place. */
export const RATE_LIMITS = {
  DEFAULT_MUTATION: { limit: 30, windowSeconds: 60 },
  CAMPAIGN_SEND: { limit: 10, windowSeconds: 60 },
  CSV_IMPORT: { limit: 5, windowSeconds: 60 },
  OAUTH: { limit: 20, windowSeconds: 600 },
  APP_UNLOCK: { limit: 10, windowSeconds: 600 },
  MANUAL_SEND: { limit: 20, windowSeconds: 60 },
} as const;
