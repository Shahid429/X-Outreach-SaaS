import { after } from "next/server";
import { getXAuthContext } from "../../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../../lib/db/admin";
import { processCampaignJobs } from "../../../../../lib/campaign/processor";

type RouteParams = {
  params: Promise<{ id: string }>;
};

export async function POST(_: Request, { params }: RouteParams) {
  const auth = await getXAuthContext();
  if (!auth) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id: campaignId } = await params;
  const admin = getAdminClient();

  // Fetch campaign
  const { data: campaign, error: campaignError } = await admin
    .from("campaigns")
    .select("id,name,message_template,status,sender_account_id,user_id")
    .eq("id", campaignId)
    .eq("user_id", auth.userId)
    .single();

  if (campaignError) {
    console.error(`[POST /api/campaigns/${campaignId}/start] Campaign fetch error:`, campaignError);
    return Response.json({ error: "Campaign not found" }, { status: 404 });
  }

  if (!campaign) {
    console.warn(`[POST /api/campaigns/${campaignId}/start] Campaign not found for user ${auth.userId}`);
    return Response.json({ error: "Campaign not found" }, { status: 404 });
  }

  if (!campaign.sender_account_id) {
    console.warn(`[POST /api/campaigns/${campaignId}/start] No sender account configured`);
    return Response.json({ error: "No sender account configured for campaign" }, { status: 400 });
  }

  if (campaign.status !== "draft" && campaign.status !== "completed" && campaign.status !== "paused") {
    console.warn(`[POST /api/campaigns/${campaignId}/start] Campaign status is ${campaign.status}, cannot start`);
    return Response.json(
      { error: `Campaign is already ${campaign.status}. Use pause/resume controls.` },
      { status: 400 }
    );
  }

  // Verify sender account exists
  const { data: senderAccount, error: senderError } = await admin
    .from("x_accounts")
    .select("id")
    .eq("id", campaign.sender_account_id)
    .eq("user_id", auth.userId)
    .maybeSingle();

  if (senderError || !senderAccount) {
    console.error(`[POST /api/campaigns/${campaignId}/start] Sender account error:`, senderError);
    return Response.json({ error: "Sender account not found" }, { status: 404 });
  }

  // Fetch only resolved leads (those with x_user_id)
  const { data: leads, error: leadsError } = await admin
    .from("leads")
    .select("id,username,x_user_id,status,failure_reason")
    .eq("campaign_id", campaignId)
    .eq("user_id", auth.userId)
    .order("created_at", { ascending: true });

  if (leadsError) {
    console.error(`[POST /api/campaigns/${campaignId}/start] Lead fetch error:`, leadsError);
    return Response.json({ 
      error: "Failed to fetch leads",
      details: leadsError.message 
    }, { status: 500 });
  }

  if (!leads || leads.length === 0) {
    console.warn(`[POST /api/campaigns/${campaignId}/start] No leads found for campaign`);
    return Response.json({ error: "No leads in this campaign. Import leads first." }, { status: 400 });
  }

  const resolvedLeads = leads.filter((l: any) => l.x_user_id);
  const unresolvedCount = leads.length - resolvedLeads.length;

  console.log(`[POST /api/campaigns/${campaignId}/start] Leads: ${leads.length} total, ${resolvedLeads.length} resolved, ${unresolvedCount} unresolved`);

  if (resolvedLeads.length === 0) {
    return Response.json({
      error: `All ${leads.length} leads failed to resolve. Check that the X usernames are correct and your X account has permission to look up users.`,
      details: leads.slice(0, 3).map((l: any) => `@${l.username}: ${l.failure_reason ?? "no x_user_id"}`),
    }, { status: 400 });
  }

  // Update campaign status to running
  await admin
    .from("campaigns")
    .update({ status: "running", updated_at: new Date().toISOString() })
    .eq("id", campaignId)
    .eq("user_id", auth.userId);

  // Create jobs for each resolved lead (skip if already exists/sent)
  const nowIso = new Date().toISOString();
  let jobsCreated = 0;
  let jobsSkipped = 0;

  for (const lead of resolvedLeads) {
    // Check if already sent to this lead
    const { data: sentMsg } = await admin
      .from("messages")
      .select("id")
      .eq("campaign_id", campaignId)
      .eq("lead_id", lead.id)
      .eq("status", "sent")
      .maybeSingle();

    if (sentMsg) {
      jobsSkipped++;
      continue; // Already sent, don't re-send
    }

    // Check if job already exists
    const { data: existingJob } = await admin
      .from("jobs")
      .select("id,status")
      .eq("campaign_id", campaignId)
      .eq("lead_id", lead.id)
      .maybeSingle();

    if (existingJob && existingJob.status === "pending") {
      jobsSkipped++;
      continue; // Job already queued
    }

    // Upsert job (insert or reset failed job to pending)
    if (existingJob) {
      await admin
        .from("jobs")
        .update({ status: "pending", attempts: 0, error: null, updated_at: nowIso })
        .eq("id", existingJob.id);
    } else {
      await admin.from("jobs").insert({
        campaign_id: campaignId,
        lead_id: lead.id,
        sender_account_id: campaign.sender_account_id,
        user_id: auth.userId,
        status: "pending",
        attempts: 0,
        created_at: nowIso,
        updated_at: nowIso,
      });
    }
    jobsCreated++;
  }

  console.log(`[POST /api/campaigns/${campaignId}/start] Jobs created: ${jobsCreated}, skipped: ${jobsSkipped}`);

  // Process jobs in the background after response is sent
  after(() => processCampaignJobs(campaignId, auth.userId));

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
