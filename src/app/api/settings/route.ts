import { getXAuthContext } from "../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../lib/db/admin";
import { getUserSettings, saveUserSettings, type UserSettings } from "../../../lib/settings/user-settings";
import { RATE_LIMITS, rateLimitResponse } from "../../../lib/security/rate-limit";
import { updateSettingsSchema } from "../../../lib/validation/settings";
import { apiError, UNAUTHORIZED, validationErrorResponse } from "../../../lib/http/api-error";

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
  await saveUserSettings(auth.userId, updated);

  return Response.json({ settings: updated });
}
