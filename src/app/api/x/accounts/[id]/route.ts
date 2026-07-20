import { getXAuthContext } from "../../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../../lib/db/admin";
import { encryptToken } from "../../../../../lib/security/token-crypto";
import { RATE_LIMITS, rateLimitResponse } from "../../../../../lib/security/rate-limit";
import { apiError, UNAUTHORIZED } from "../../../../../lib/http/api-error";
import { createLogger } from "../../../../../lib/logging/logger";

const log = createLogger("api/x/accounts/:id");

type RouteParams = {
  params: Promise<{ id: string }>;
};

export async function DELETE(_: Request, { params }: RouteParams) {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const rateLimited = await rateLimitResponse(
    `x-accounts:delete:${auth.userId}`,
    RATE_LIMITS.DEFAULT_MUTATION.limit,
    RATE_LIMITS.DEFAULT_MUTATION.windowSeconds,
  );
  if (rateLimited) return rateLimited;

  const { id } = await params;
  const admin = getAdminClient();

  const { data: account, error: fetchError } = await admin
    .from("x_accounts")
    .select("id")
    .eq("id", id)
    .eq("user_id", auth.userId)
    .maybeSingle();

  if (fetchError) {
    log.error("Fetch error", { accountId: id, error: fetchError.message });
    return apiError("Failed to look up account", 500, "db_error");
  }
  if (!account) {
    return apiError("Account not found", 404, "not_found");
  }

  // Soft-disconnect rather than a hard delete: jobs/messages reference
  // sender_account_id with ON DELETE CASCADE, so hard-deleting this row would
  // silently wipe delivery history for every campaign ever sent through this
  // account. Instead: deactivate it and scrub the stored credentials, which
  // satisfies "revoke connection" / "remove stored credentials" without losing
  // history. Campaigns using it as sender_account_id keep the reference but can
  // no longer send (every send path checks is_active=true).
  const { error: updateError } = await admin
    .from("x_accounts")
    .update({
      is_active: false,
      access_token_enc: encryptToken(""),
      refresh_token_enc: null,
      token_expires_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", auth.userId);

  if (updateError) {
    log.error("Update error", { accountId: id, error: updateError.message });
    return apiError("Failed to disconnect account", 500, "db_error");
  }

  return Response.json({ ok: true });
}
