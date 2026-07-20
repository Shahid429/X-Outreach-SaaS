import { getXAuthContext } from "../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../lib/db/admin";
import { RATE_LIMITS, rateLimitResponse } from "../../../../lib/security/rate-limit";
import { apiError, UNAUTHORIZED } from "../../../../lib/http/api-error";
import { createLogger } from "../../../../lib/logging/logger";

const log = createLogger("api/leads/:id");

type RouteParams = {
  params: Promise<{ id: string }>;
};

export async function DELETE(_: Request, { params }: RouteParams) {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const rateLimited = await rateLimitResponse(
    `leads:delete:${auth.userId}`,
    RATE_LIMITS.DEFAULT_MUTATION.limit,
    RATE_LIMITS.DEFAULT_MUTATION.windowSeconds,
  );
  if (rateLimited) return rateLimited;

  const { id } = await params;
  const admin = getAdminClient();
  const { error } = await admin.from("leads").delete().eq("id", id).eq("user_id", auth.userId);

  if (error) {
    log.error("DELETE query error", { leadId: id, error: error.message });
    return apiError("Failed to delete lead", 500, "db_error");
  }

  return Response.json({ ok: true });
}
