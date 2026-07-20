import { getXAuthContext } from "../../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../../lib/db/admin";
import { RATE_LIMITS, rateLimitResponse } from "../../../../../lib/security/rate-limit";
import { apiError, UNAUTHORIZED } from "../../../../../lib/http/api-error";
import { createLogger } from "../../../../../lib/logging/logger";
import { logActivity } from "../../../../../lib/campaign/activity-log";

const log = createLogger("api/campaigns/:id/pause");

type RouteParams = {
  params: Promise<{ id: string }>;
};

export async function POST(_: Request, { params }: RouteParams) {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const rateLimited = await rateLimitResponse(
    `campaigns:pause:${auth.userId}`,
    RATE_LIMITS.DEFAULT_MUTATION.limit,
    RATE_LIMITS.DEFAULT_MUTATION.windowSeconds,
  );
  if (rateLimited) return rateLimited;

  const { id } = await params;
  const admin = getAdminClient();
  const { error } = await admin
    .from("campaigns")
    .update({ status: "paused", updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", auth.userId);

  if (error) {
    log.error("Update error", { campaignId: id, error: error.message });
    return apiError("Failed to pause campaign", 500, "db_error");
  }

  await logActivity(auth.userId, id, "campaign_paused", "Campaign paused.");

  return Response.json({ status: "paused" });
}
