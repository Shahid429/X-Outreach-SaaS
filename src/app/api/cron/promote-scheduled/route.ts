import { getAdminClient } from "../../../../lib/db/admin";
import { startCampaignNow } from "../../../../lib/campaign/lifecycle";
import { createLogger } from "../../../../lib/logging/logger";

const log = createLogger("api/cron/promote-scheduled");

type PromotionResult = {
  campaignId: string;
  jobsCreated?: number;
  jobsSkipped?: number;
  skipped?: boolean;
  reason?: string;
  error?: string;
};

/**
 * Triggered on a schedule by Vercel Cron (see vercel.json) via a GET request
 * carrying `Authorization: Bearer $CRON_SECRET` (Vercel adds this header
 * automatically for cron-triggered requests when CRON_SECRET is set).
 * Promotes any "queued" campaign whose schedule_at has arrived to "running".
 */
export async function GET(request: Request) {
  const providedSecret = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const expectedSecret = process.env.CRON_SECRET;

  if (!expectedSecret || providedSecret !== expectedSecret) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const admin = getAdminClient();
  const nowIso = new Date().toISOString();

  const { data: dueCampaigns, error } = await admin
    .from("campaigns")
    .select("id,user_id,sender_account_id")
    .eq("status", "queued")
    .not("schedule_at", "is", null)
    .lte("schedule_at", nowIso);

  if (error) {
    log.error("Failed to query due campaigns", { error: error.message });
    return Response.json({ error: error.message }, { status: 500 });
  }

  const results: PromotionResult[] = [];

  for (const campaign of dueCampaigns ?? []) {
    if (!campaign.sender_account_id) {
      results.push({ campaignId: campaign.id, skipped: true, reason: "no_sender_account" });
      continue;
    }

    try {
      const { jobsCreated, jobsSkipped } = await startCampaignNow(
        campaign.id,
        campaign.user_id,
        campaign.sender_account_id,
      );
      results.push({ campaignId: campaign.id, jobsCreated, jobsSkipped });
    } catch (err) {
      log.error("Failed to start campaign", { campaignId: campaign.id, err });
      results.push({
        campaignId: campaign.id,
        error: err instanceof Error ? err.message : "unknown_error",
      });
    }
  }

  return Response.json({ promoted: results.length, results });
}
