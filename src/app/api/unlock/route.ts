import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, validationErrorResponse } from "../../../lib/http/api-error";
import { createLogger } from "../../../lib/logging/logger";
import { RATE_LIMITS, checkRateLimit, getClientIp } from "../../../lib/security/rate-limit";
import {
  getAppGateCookieName,
  getAppGateMaxAgeSeconds,
  signGateCookieValue,
  verifyAppPassword,
} from "../../../lib/security/app-gate";

const log = createLogger("unlock");

const unlockSchema = z.object({
  password: z.string().min(1).max(500),
});

export async function POST(request: Request) {
  const rateLimit = await checkRateLimit(
    `app-unlock:${getClientIp(request)}`,
    RATE_LIMITS.APP_UNLOCK.limit,
    RATE_LIMITS.APP_UNLOCK.windowSeconds,
  );
  if (!rateLimit.allowed) {
    return apiError("Too many attempts. Please try again later.", 429, "rate_limited");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid request body", 400, "invalid_json");
  }

  const parsed = unlockSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  let valid: boolean;
  try {
    valid = verifyAppPassword(parsed.data.password);
  } catch (err) {
    log.error("APP_PASSWORD not configured", { error: err instanceof Error ? err.message : "unknown" });
    return apiError("The app password is not configured on the server.", 500, "app_password_missing");
  }

  if (!valid) {
    return apiError("Incorrect password.", 401, "incorrect_password");
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: getAppGateCookieName(),
    value: await signGateCookieValue(),
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: getAppGateMaxAgeSeconds(),
  });
  return response;
}
