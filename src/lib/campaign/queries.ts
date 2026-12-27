import { getAdminClient } from "../db/admin";

type MessageRow = { lead_id: string; status: string; sent_at: string | null; error: string | null };
type JobRow = { lead_id: string; status: string; attempts: number; error: string | null };

export type CampaignLeadWithStatus = {
  lead_id: string;
  username: string;
  display_name: string;
  x_url: string;
  lead_status: string;
  failure_reason: string | null;
  x_user_id: string | null;
  custom_sms: string | null;
  message_status: string;
  sent_at: string | null;
  error: string | null;
  job_attempts: number;
};

/**
 * Joins a campaign's leads with their latest message/job status for display -
 * the per-lead "what happened to this send" view used by the campaign detail
 * page. Centralized here (rather than inlined in the route) so the join logic
 * has one home if it's ever needed elsewhere (e.g. an export feature).
 */
export async function getCampaignLeadsWithStatus(
  campaignId: string,
  userId: string,
): Promise<CampaignLeadWithStatus[] | null> {
  const admin = getAdminClient();

  const { data: campaign, error: campaignError } = await admin
    .from("campaigns")
    .select("id")
    .eq("id", campaignId)
    .eq("user_id", userId)
    .single();

  if (campaignError || !campaign) {
    return null;
  }

  const { data: leads, error: leadsError } = await admin
    .from("leads")
    .select("id,username,display_name,x_user_id,custom_sms,status,failure_reason")
    .eq("campaign_id", campaignId)
    .order("created_at", { ascending: false });

  if (leadsError || !leads || leads.length === 0) {
    return [];
  }

  const leadIds = leads.map((l) => l.id);

  const [messagesRes, jobsRes] = await Promise.all([
    admin
      .from("messages")
      .select("lead_id,status,sent_at,error")
      .eq("campaign_id", campaignId)
      .in("lead_id", leadIds)
      .order("created_at", { ascending: false }), // latest attempt wins below
    admin.from("jobs").select("lead_id,status,attempts,error").eq("campaign_id", campaignId).in("lead_id", leadIds),
  ]);

  const messageMap = new Map<string, MessageRow>();
  ((messagesRes.data ?? []) as MessageRow[]).forEach((msg) => {
    if (!messageMap.has(msg.lead_id)) {
      messageMap.set(msg.lead_id, msg);
    }
  });

  const jobMap = new Map<string, JobRow>();
  ((jobsRes.data ?? []) as JobRow[]).forEach((j) => jobMap.set(j.lead_id, j));

  return leads.map((lead) => {
    const message = messageMap.get(lead.id);
    const job = jobMap.get(lead.id);

    // Priority: message status > unresolved > unreachable > job status > pending
    let displayStatus: string;
    if (message) {
      displayStatus = message.status;
    } else if (!lead.x_user_id) {
      displayStatus = "unresolved";
    } else if (lead.status === "failed") {
      displayStatus = "blocked"; // found on X, but their messages are closed
    } else if (job) {
      displayStatus = job.status;
    } else {
      displayStatus = "pending";
    }

    return {
      lead_id: lead.id,
      username: lead.username,
      display_name: lead.display_name || lead.username,
      x_url: `https://x.com/${lead.username}`,
      lead_status: lead.status,
      failure_reason: lead.failure_reason,
      x_user_id: lead.x_user_id,
      custom_sms: lead.custom_sms || null,
      message_status: displayStatus,
      sent_at: message?.sent_at ?? null,
      error: message?.error ?? job?.error ?? lead.failure_reason ?? null,
      job_attempts: job?.attempts ?? 0,
    };
  });
}

export type CampaignStats = { total: number; sent: number; failed: number; blocked: number };

/** Exact lead/message counts for one campaign, counted in Postgres rather than by fetching rows. */
export async function getCampaignStats(campaignId: string, userId: string): Promise<CampaignStats> {
  const admin = getAdminClient();
  const countMessages = (status: string) =>
    admin
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("campaign_id", campaignId)
      .eq("user_id", userId)
      .eq("status", status);

  const [leads, sent, failed, blocked] = await Promise.all([
    admin
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("campaign_id", campaignId)
      .eq("user_id", userId),
    countMessages("sent"),
    countMessages("failed"),
    countMessages("blocked"),
  ]);

  return {
    total: leads.count ?? 0,
    sent: sent.count ?? 0,
    failed: failed.count ?? 0,
    blocked: blocked.count ?? 0,
  };
}
