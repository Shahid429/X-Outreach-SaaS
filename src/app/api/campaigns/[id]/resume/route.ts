import { after } from "next/server";
import { getXAuthContext } from "../../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../../lib/db/admin";
import { processCampaignJobs } from "../../../../../lib/campaign/processor";
import { RATE_LIMITS, rateLimitResponse } from "../../../../../lib/security/rate-limit";
import { apiError, UNAUTHORIZED } from "../../../../../lib/http/api-error";
import { createLogger } from "../../../../../lib/logging/logger";
import { logActivity } from "../../../../../lib/campaign/activity-log";

const log = createLogger("api/campaigns/:id/resume");

type RouteParams = {
  params: Promise<{ id: string }>;
};

export async function POST(_: Request, { params }: RouteParams) {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const rateLimited = await rateLimitResponse(
    `campaigns:send:${auth.userId}`,
    RATE_LIMITS.CAMPAIGN_SEND.limit,
    RATE_LIMITS.CAMPAIGN_SEND.windowSeconds,
  );
  if (rateLimited) return rateLimited;

  const { id } = await params;
  const admin = getAdminClient();

  // Reset any stuck "processing" jobs back to "pending" so they get re-picked
  await admin
    .from("jobs")
    .update({ status: "pending", updated_at: new Date().toISOString() })
    .eq("campaign_id", id)
    .eq("user_id", auth.userId)
    .eq("status", "processing");

  const { error } = await admin
    .from("campaigns")
    .update({ status: "running", updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", auth.userId);

  if (error) {
    log.error("Update error", { campaignId: id, error: error.message });
    return apiError("Failed to resume campaign", 500, "db_error");
  }

  await logActivity(auth.userId, id, "campaign_resumed", "Campaign resumed.");

  // Re-trigger background processing after response is sent
  after(() => processCampaignJobs(id, auth.userId));

  return Response.json({ status: "running" });
}
