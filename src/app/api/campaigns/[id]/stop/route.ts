import { getXAuthContext } from "../../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../../lib/db/admin";
import { RATE_LIMITS, rateLimitResponse } from "../../../../../lib/security/rate-limit";
import { apiError, UNAUTHORIZED } from "../../../../../lib/http/api-error";
import { createLogger } from "../../../../../lib/logging/logger";
import { logActivity } from "../../../../../lib/campaign/activity-log";

const log = createLogger("api/campaigns/:id/stop");

type RouteParams = {
  params: Promise<{ id: string }>;
};

const STOPPABLE_STATUSES = ["running", "paused", "queued"];

// Permanently terminates a campaign - distinct from Pause (resumable). Cancels
// any remaining pending/processing jobs for good; the only way to relaunch a
// stopped campaign is to duplicate it.
export async function POST(_: Request, { params }: RouteParams) {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const rateLimited = await rateLimitResponse(
    `campaigns:stop:${auth.userId}`,
    RATE_LIMITS.DEFAULT_MUTATION.limit,
    RATE_LIMITS.DEFAULT_MUTATION.windowSeconds,
  );
  if (rateLimited) return rateLimited;

  const { id } = await params;
  const admin = getAdminClient();

  const { data: campaign, error: fetchError } = await admin
    .from("campaigns")
    .select("id,status")
    .eq("id", id)
    .eq("user_id", auth.userId)
    .maybeSingle();

  if (fetchError) {
    log.error("Fetch error", { campaignId: id, error: fetchError.message });
    return apiError("Failed to load campaign", 500, "db_error");
  }
  if (!campaign) {
    return apiError("Campaign not found", 404, "not_found");
  }
  if (!STOPPABLE_STATUSES.includes(campaign.status)) {
    return apiError(`Campaign is already ${campaign.status} and cannot be stopped.`, 400, "invalid_status");
  }

  const { error: jobsError } = await admin
    .from("jobs")
    .update({ status: "cancelled", updated_at: new Date().toISOString() })
    .eq("campaign_id", id)
    .eq("user_id", auth.userId)
    .in("status", ["pending", "processing"]);

  if (jobsError) {
    log.error("Job cancel error", { campaignId: id, error: jobsError.message });
    return apiError("Failed to cancel remaining jobs", 500, "db_error");
  }

  const { error: updateError } = await admin
    .from("campaigns")
    .update({ status: "stopped", updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", auth.userId);

  if (updateError) {
    log.error("Update error", { campaignId: id, error: updateError.message });
    return apiError("Failed to stop campaign", 500, "db_error");
  }

  await logActivity(auth.userId, id, "campaign_stopped", "Campaign stopped permanently.");

  return Response.json({ status: "stopped" });
}
