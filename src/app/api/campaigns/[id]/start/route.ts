import { getXAuthContext } from "../../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../../lib/db/admin";
import { startCampaignNow } from "../../../../../lib/campaign/lifecycle";
import { RATE_LIMITS, rateLimitResponse } from "../../../../../lib/security/rate-limit";
import { UNAUTHORIZED } from "../../../../../lib/http/api-error";
import { createLogger } from "../../../../../lib/logging/logger";
import { logActivity } from "../../../../../lib/campaign/activity-log";

const log = createLogger("api/campaigns/:id/start");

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

  const { id: campaignId } = await params;
  const admin = getAdminClient();

  // Fetch campaign
  const { data: campaign, error: campaignError } = await admin
    .from("campaigns")
    .select("id,name,message_template,status,sender_account_id,user_id,schedule_at")
    .eq("id", campaignId)
    .eq("user_id", auth.userId)
    .single();

  if (campaignError) {
    log.error("Campaign fetch error", { campaignId, error: campaignError });
    return Response.json({ error: "Campaign not found" }, { status: 404 });
  }

  if (!campaign) {
    log.warn("Campaign not found for user", { campaignId, userId: auth.userId });
    return Response.json({ error: "Campaign not found" }, { status: 404 });
  }

  if (!campaign.sender_account_id) {
    log.warn("No sender account configured", { campaignId });
    return Response.json({ error: "No sender account configured for campaign" }, { status: 400 });
  }

  const startableStatuses = ["draft", "completed", "paused", "queued"];
  if (!startableStatuses.includes(campaign.status)) {
    log.warn("Campaign status not startable", { campaignId, status: campaign.status });
    return Response.json(
      { error: `Campaign is already ${campaign.status}. Use pause/resume controls.` },
      { status: 400 }
    );
  }

  // Verify sender account exists and is still connected
  const { data: senderAccount, error: senderError } = await admin
    .from("x_accounts")
    .select("id")
    .eq("id", campaign.sender_account_id)
    .eq("user_id", auth.userId)
    .eq("is_active", true)
    .maybeSingle();

  if (senderError || !senderAccount) {
    log.error("Sender account error", { campaignId, error: senderError });
    return Response.json(
      { error: "Sender account not found or disconnected. Choose a different account and try again." },
      { status: 404 },
    );
  }

  // Fetch only resolved leads (those with x_user_id)
  const { data: leads, error: leadsError } = await admin
    .from("leads")
    .select("id,username,x_user_id,status,failure_reason")
    .eq("campaign_id", campaignId)
    .eq("user_id", auth.userId)
    .order("created_at", { ascending: true });

  if (leadsError) {
    log.error("Lead fetch error", { campaignId, error: leadsError });
    return Response.json({
      error: "Failed to fetch leads",
      details: leadsError.message
    }, { status: 500 });
  }

  if (!leads || leads.length === 0) {
    log.warn("No leads found for campaign", { campaignId });
    return Response.json({ error: "No leads in this campaign. Import leads first." }, { status: 400 });
  }

  // Only leads that fully resolved (have an x_user_id AND are marked "resolved" -
  // e.g. not a lead X reported as DM-unreachable) are eligible to be queued.
  const resolvedLeads = leads.filter((l) => l.x_user_id && l.status === "resolved");
  const unresolvedCount = leads.length - resolvedLeads.length;

  log.info("Lead resolution summary", {
    campaignId,
    total: leads.length,
    resolved: resolvedLeads.length,
    unresolved: unresolvedCount,
  });

  if (resolvedLeads.length === 0) {
    return Response.json({
      error: `All ${leads.length} leads failed to resolve. Check that the X usernames are correct and your X account has permission to look up users.`,
      details: leads.slice(0, 3).map((l) => `@${l.username}: ${l.failure_reason ?? "no x_user_id"}`),
    }, { status: 400 });
  }

  // If this campaign has a future schedule_at and isn't already queued (i.e. the
  // user isn't explicitly forcing an early start on an already-scheduled
  // campaign), defer to the cron promoter instead of sending immediately.
  const scheduleAtMs = campaign.schedule_at ? new Date(campaign.schedule_at).getTime() : null;
  const shouldDefer = campaign.status !== "queued" && scheduleAtMs !== null && scheduleAtMs > Date.now();

  if (shouldDefer) {
    await admin
      .from("campaigns")
      .update({ status: "queued", updated_at: new Date().toISOString() })
      .eq("id", campaignId)
      .eq("user_id", auth.userId);

    await logActivity(
      auth.userId,
      campaignId,
      "campaign_scheduled",
      `Campaign scheduled to start at ${campaign.schedule_at}.`,
    );

    return Response.json({
      message: `Campaign scheduled to start at ${campaign.schedule_at}`,
      campaignId,
      status: "queued",
      scheduleAt: campaign.schedule_at,
      totalLeads: leads.length,
      resolvedLeads: resolvedLeads.length,
      unresolvedLeads: unresolvedCount,
    });
  }

  const { jobsCreated, jobsSkipped } = await startCampaignNow(
    campaignId,
    auth.userId,
    campaign.sender_account_id,
  );

  log.info("Jobs created", { campaignId, jobsCreated, jobsSkipped });

  await logActivity(
    auth.userId,
    campaignId,
    "campaign_started",
    `Campaign started — ${jobsCreated} DMs queued.`,
  );

  return Response.json({
    message: `Campaign started — ${jobsCreated} DMs queued, ${jobsSkipped} already sent`,
    campaignId,
    totalLeads: leads.length,
    resolvedLeads: resolvedLeads.length,
    unresolvedLeads: unresolvedCount,
    jobsCreated,
    jobsSkipped,
  });
}
