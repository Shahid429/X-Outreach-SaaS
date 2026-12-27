import { getXAuthContext } from "../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../lib/db/admin";
import { getUserSettings, saveUserSettings, type UserSettings } from "../../../lib/settings/user-settings";
import { RATE_LIMITS, rateLimitResponse } from "../../../lib/security/rate-limit";
import { updateSettingsSchema } from "../../../lib/validation/settings";
import { apiError, UNAUTHORIZED, validationErrorResponse } from "../../../lib/http/api-error";
import { createLogger } from "../../../lib/logging/logger";

const log = createLogger("api/settings");

export async function GET() {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const settings = await getUserSettings(auth.userId);
  return Response.json({ settings });
}

export async function PATCH(request: Request) {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const rateLimited = await rateLimitResponse(
    `settings:update:${auth.userId}`,
    RATE_LIMITS.DEFAULT_MUTATION.limit,
    RATE_LIMITS.DEFAULT_MUTATION.windowSeconds,
  );
  if (rateLimited) return rateLimited;

  const parsed = updateSettingsSchema.safeParse(await request.json());
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }
  const body = parsed.data;

  if (body.defaultSenderAccountId !== undefined && body.defaultSenderAccountId !== null) {
    const admin = getAdminClient();
    const { data: account } = await admin
      .from("x_accounts")
      .select("id")
      .eq("id", body.defaultSenderAccountId)
      .eq("user_id", auth.userId)
      .maybeSingle();

    if (!account) {
      return apiError("defaultSenderAccountId does not belong to this user", 400, "invalid_sender_account");
    }
  }

  const current = await getUserSettings(auth.userId);
  const updated: UserSettings = { ...current, ...body };
  try {
    await saveUserSettings(auth.userId, updated);
  } catch (err) {
    log.error("Save failed", { error: err instanceof Error ? err.message : "unknown_error" });
    return apiError("Settings weren't saved. Try again.", 500, "db_error");
  }

  return Response.json({ settings: updated });
}
