import { getAdminClient } from "../db/admin";
import { attemptSendForJob } from "./processor";

export type ManualSendResult =
  | { ok: true }
  | { ok: false; error: string; code: string };

/**
 * Shared by the manual "Send" and "Retry" per-lead routes -- both need the
 * same campaign/lead lookups and the same single-attempt send, differing only
 * in which prior state is required (nothing sent yet vs. a prior failure).
 */
export async function manualSendToLead(
  campaignId: string,
  userId: string,
  leadId: string,
  options: { requireRetryable: boolean },
): Promise<ManualSendResult> {
  const admin = getAdminClient();

  const { data: campaign } = await admin
    .from("campaigns")
    .select("id,message_template,campaign_type,sender_account_id,send_delay_ms")
    .eq("id", campaignId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!campaign) {
    return { ok: false, error: "Campaign not found.", code: "not_found" };
  }
  if (!campaign.sender_account_id) {
    return { ok: false, error: "No sender account configured for this campaign.", code: "no_sender" };
  }

  const { data: lead } = await admin
    .from("leads")
    .select("id,status,x_user_id")
    .eq("id", leadId)
    .eq("campaign_id", campaignId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!lead) {
    return { ok: false, error: "Lead not found.", code: "not_found" };
  }
  if (lead.status !== "resolved" || !lead.x_user_id) {
    return { ok: false, error: "This lead has not been resolved to an X user yet.", code: "lead_not_resolved" };
  }

  const { data: sentMessage } = await admin
    .from("messages")
    .select("id")
    .eq("campaign_id", campaignId)
    .eq("lead_id", leadId)
    .eq("status", "sent")
    .maybeSingle();

  if (sentMessage) {
    return { ok: false, error: "This lead has already been sent a message.", code: "already_sent" };
  }

  if (options.requireRetryable) {
    const { data: latestMessage } = await admin
      .from("messages")
      .select("status")
      .eq("campaign_id", campaignId)
      .eq("lead_id", leadId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!latestMessage || !["failed", "blocked"].includes(latestMessage.status)) {
      return { ok: false, error: "This lead has no failed send to retry.", code: "nothing_to_retry" };
    }
  }

  const { data: existingJob } = await admin
    .from("jobs")
    .select("id,attempts")
    .eq("campaign_id", campaignId)
    .eq("lead_id", leadId)
    .maybeSingle();

  let job: { id: string; lead_id: string; attempts: number };
  if (existingJob) {
    await admin
      .from("jobs")
      .update({ status: "processing", updated_at: new Date().toISOString() })
      .eq("id", existingJob.id);
    job = { id: existingJob.id, lead_id: leadId, attempts: existingJob.attempts ?? 0 };
  } else {
    const { data: insertedJob, error: insertError } = await admin
      .from("jobs")
      .insert({
        campaign_id: campaignId,
        lead_id: leadId,
        sender_account_id: campaign.sender_account_id,
        user_id: userId,
        status: "processing",
        attempts: 0,
      })
      .select("id,attempts")
      .single();

    if (insertError || !insertedJob) {
      return { ok: false, error: "Failed to create send job.", code: "db_error" };
    }
    job = { id: insertedJob.id, lead_id: leadId, attempts: insertedJob.attempts ?? 0 };
  }

  const outcome = await attemptSendForJob(admin, userId, campaign, job, { keepPendingOnHalt: false });
  if (outcome.status !== "sent") {
    const error = outcome.status === "halted" ? outcome.error.message : outcome.error;
    return { ok: false, error, code: "send_failed" };
  }

  return { ok: true };
}
