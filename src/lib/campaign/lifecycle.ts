import { after } from "next/server";
import { getAdminClient } from "../db/admin";
import { processCampaignJobs } from "./processor";

export type StartCampaignResult = {
  jobsCreated: number;
  jobsSkipped: number;
};

/**
 * Marks a campaign "running", creates jobs for any resolved lead that doesn't
 * already have one (skipping leads already sent or already queued), and kicks
 * off background sending via processCampaignJobs(). Shared between the
 * immediate POST /start path and the scheduled-campaign cron promoter, so
 * "start now" and "start because schedule_at arrived" can't drift apart.
 *
 * `requeueFailed: false` leaves failed/cancelled jobs alone. The cron promoter
 * uses it because it also continues campaigns that waited out a rate limit, and
 * retrying a failed lead must stay an explicit user action.
 */
export async function startCampaignNow(
  campaignId: string,
  userId: string,
  senderAccountId: string,
  { requeueFailed = true }: { requeueFailed?: boolean } = {},
): Promise<StartCampaignResult> {
  const admin = getAdminClient();
  const nowIso = new Date().toISOString();

  const { data: leads } = await admin
    .from("leads")
    .select("id,x_user_id,status")
    .eq("campaign_id", campaignId)
    .eq("user_id", userId);

  // Only leads that fully resolved (have an x_user_id AND are marked "resolved" -
  // not a lead X reported as DM-unreachable) are eligible to be queued.
  const resolvedLeadIds = (leads ?? [])
    .filter((l) => l.x_user_id && l.status === "resolved")
    .map((l) => l.id);

  const [sentMessagesRes, existingJobsRes] = await Promise.all([
    admin
      .from("messages")
      .select("lead_id")
      .eq("campaign_id", campaignId)
      .eq("status", "sent")
      .in("lead_id", resolvedLeadIds),
    admin
      .from("jobs")
      .select("id,lead_id,status")
      .eq("campaign_id", campaignId)
      .in("lead_id", resolvedLeadIds),
  ]);

  const alreadySentLeadIds = new Set((sentMessagesRes.data ?? []).map((m) => m.lead_id));
  const existingJobByLeadId = new Map((existingJobsRes.data ?? []).map((j) => [j.lead_id, j]));

  const jobIdsToReset: string[] = [];
  const jobsToInsert: Array<{
    campaign_id: string;
    lead_id: string;
    sender_account_id: string;
    user_id: string;
    status: "pending";
    attempts: number;
    created_at: string;
    updated_at: string;
  }> = [];
  let jobsSkipped = 0;

  for (const leadId of resolvedLeadIds) {
    if (alreadySentLeadIds.has(leadId)) {
      jobsSkipped++;
      continue;
    }

    const existingJob = existingJobByLeadId.get(leadId);
    const leaveAsIs =
      existingJob?.status === "pending" ||
      (!requeueFailed && ["failed", "cancelled"].includes(existingJob?.status));
    if (existingJob && leaveAsIs) {
      jobsSkipped++;
      continue;
    }

    if (existingJob) {
      jobIdsToReset.push(existingJob.id);
    } else {
      jobsToInsert.push({
        campaign_id: campaignId,
        lead_id: leadId,
        sender_account_id: senderAccountId,
        user_id: userId,
        status: "pending",
        attempts: 0,
        created_at: nowIso,
        updated_at: nowIso,
      });
    }
  }

  await Promise.all([
    jobIdsToReset.length > 0
      ? admin
          .from("jobs")
          .update({ status: "pending", attempts: 0, error: null, updated_at: nowIso })
          .in("id", jobIdsToReset)
      : Promise.resolve(),
    jobsToInsert.length > 0 ? admin.from("jobs").insert(jobsToInsert) : Promise.resolve(),
    admin
      .from("campaigns")
      .update({ status: "running", updated_at: nowIso })
      .eq("id", campaignId)
      .eq("user_id", userId),
  ]);

  after(() => processCampaignJobs(campaignId, userId));

  return { jobsCreated: jobIdsToReset.length + jobsToInsert.length, jobsSkipped };
}
