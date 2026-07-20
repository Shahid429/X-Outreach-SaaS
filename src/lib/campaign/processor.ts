import { getAdminClient } from "../db/admin";
import { renderTemplate } from "./template";
import { xApiFetch } from "../x/client";
import { forceRefreshAccessToken, getValidAccessToken } from "../x/account-store";
import { getUserSettings } from "../settings/user-settings";
import { createLogger } from "../logging/logger";
import { logActivity } from "./activity-log";

const log = createLogger("processor");

// Thrown when X's API rejects a DM specifically because the recipient can't be
// messaged (e.g. DMs closed to non-followers) - a permanent, non-retryable outcome,
// distinct from transient failures (rate limits, 5xx) that are worth retrying.
class DmBlockedError extends Error {}

// Thrown when the access token itself was rejected - worth a single forced
// refresh-and-retry before giving up, since the token may have just expired.
class DmUnauthorizedError extends Error {}

// Thrown when X rate-limited the request and xApiFetch's own retries were
// exhausted - surfaced with a human-readable message instead of the raw body.
class DmRateLimitedError extends Error {}

async function sendDm(participantId: string, text: string, accessToken: string) {
  const url = `https://api.x.com/2/dm_conversations/with/${encodeURIComponent(participantId)}/messages`;
  const response = await xApiFetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text }),
  });

  if (!response.ok) {
    const body = await response.text();
    if (response.status === 403) {
      throw new DmBlockedError(`dm_blocked_403:${body}`);
    }
    if (response.status === 401) {
      throw new DmUnauthorizedError(`dm_unauthorized_401:${body}`);
    }
    if (response.status === 429) {
      throw new DmRateLimitedError("Rate limited by X. Try again in a few minutes.");
    }
    throw new Error(`dm_send_failed_${response.status}:${body}`);
  }

  const payload = (await response.json()) as {
    data?: { dm_event_id?: string; dm_conversation_id?: string };
  };

  return {
    dmEventId: payload.data?.dm_event_id ?? null,
    conversationId: payload.data?.dm_conversation_id ?? null,
  };
}

type ProcessorCampaign = {
  id: string;
  message_template: string;
  campaign_type: string;
  sender_account_id: string | null;
  send_delay_ms: number | null;
};

type ProcessorJob = {
  id: string;
  lead_id: string;
  attempts: number;
};

/**
 * Attempts exactly one send for one job - no automatic retry loop. Used both by
 * the campaign-wide processing loop below and by the manual send/retry routes
 * (src/lib/campaign/manual-send.ts), so there is one single-attempt-send code
 * path instead of it being duplicated per caller.
 *
 * On any failure other than DmBlockedError, the job is finalized as "failed"
 * immediately (no requeue) - retrying a failed lead is now an explicit manual
 * action, not something the processor does on its own.
 */
export async function attemptSendForJob(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- admin client is intentionally <any>-typed, see src/lib/db/admin.ts
  admin: any,
  userId: string,
  campaign: ProcessorCampaign,
  job: ProcessorJob,
): Promise<void> {
  try {
    const [{ data: lead }, { data: senderAccount }] = await Promise.all([
      admin
        .from("leads")
        .select("id,username,display_name,x_user_id,custom_sms")
        .eq("id", job.lead_id)
        .maybeSingle(),
      admin
        .from("x_accounts")
        .select("id")
        .eq("id", campaign.sender_account_id)
        .eq("user_id", userId)
        .eq("is_active", true)
        .maybeSingle(),
    ]);

    if (!lead || !senderAccount) {
      await admin
        .from("jobs")
        .update({ status: "failed", error: "missing_dependencies", updated_at: new Date().toISOString() })
        .eq("id", job.id);
      return;
    }

    if (!lead.x_user_id) {
      await admin
        .from("jobs")
        .update({ status: "failed", error: "lead_not_resolved", updated_at: new Date().toISOString() })
        .eq("id", job.id);
      return;
    }

    // Duplicate check — never send the same campaign DM to the same lead twice
    const { data: existingMsg } = await admin
      .from("messages")
      .select("id")
      .eq("campaign_id", campaign.id)
      .eq("lead_id", lead.id)
      .eq("status", "sent")
      .maybeSingle();

    if (existingMsg) {
      log.info("Skipping lead - already sent", { campaignId: campaign.id, username: lead.username });
      await admin
        .from("jobs")
        .update({ status: "sent", updated_at: new Date().toISOString() })
        .eq("id", job.id);
      return;
    }

    const accessToken = await getValidAccessToken(senderAccount.id, userId);
    if (!accessToken) {
      await admin
        .from("jobs")
        .update({ status: "failed", error: "sender_account_unauthorized", updated_at: new Date().toISOString() })
        .eq("id", job.id);
      return;
    }

    // Use custom_sms if campaign is custom_message type, otherwise use template
    const messageText = campaign.campaign_type === "custom_message"
      ? (lead.custom_sms || "")
      : renderTemplate(campaign.message_template, {
          username: lead.username,
          display_name: lead.display_name,
        });

    if (!messageText) {
      await admin
        .from("jobs")
        .update({ status: "failed", error: "no_message_text", updated_at: new Date().toISOString() })
        .eq("id", job.id);
      return;
    }

    log.info("Sending DM", { campaignId: campaign.id, username: lead.username, xUserId: lead.x_user_id });
    let dm;
    try {
      dm = await sendDm(lead.x_user_id, messageText, accessToken);
    } catch (sendErr) {
      if (!(sendErr instanceof DmUnauthorizedError)) {
        throw sendErr;
      }
      // Token may have just been revoked/rotated - force a refresh and retry once.
      const refreshedToken = await forceRefreshAccessToken(senderAccount.id, userId);
      if (!refreshedToken) {
        throw sendErr;
      }
      dm = await sendDm(lead.x_user_id, messageText, refreshedToken);
    }
    log.info("DM sent", { campaignId: campaign.id, username: lead.username, dmEventId: dm.dmEventId });

    await admin.from("messages").insert({
      campaign_id: campaign.id,
      lead_id: lead.id,
      sender_account_id: senderAccount.id,
      user_id: userId,
      dm_event_id: dm.dmEventId,
      dm_conversation_id: dm.conversationId,
      status: "sent",
      sent_at: new Date().toISOString(),
    });

    await admin
      .from("jobs")
      .update({ status: "sent", attempts: (job.attempts ?? 0) + 1, updated_at: new Date().toISOString() })
      .eq("id", job.id);
  } catch (err) {
    const attempts = (job.attempts ?? 0) + 1;
    const isBlocked = err instanceof DmBlockedError;
    const errorMessage = err instanceof DmRateLimitedError
      ? err.message
      : err instanceof Error
        ? err.message
        : "unknown_error";

    log.error("Failed DM for lead", { campaignId: campaign.id, leadId: job.lead_id, attempts, errorMessage });

    // Single attempt only - any failure (rate-limited, blocked, or otherwise) is
    // terminal here. The user retries manually via the retry endpoint instead of
    // the processor silently requeuing it.
    await admin
      .from("jobs")
      .update({ status: "failed", attempts, error: errorMessage, updated_at: new Date().toISOString() })
      .eq("id", job.id);

    await admin.from("messages").insert({
      campaign_id: campaign.id,
      lead_id: job.lead_id,
      sender_account_id: campaign.sender_account_id,
      user_id: userId,
      status: isBlocked ? "blocked" : "failed",
      error: errorMessage,
    });
  }
}

/**
 * Processes pending jobs for a campaign directly from the database.
 * No Redis required. Checks campaign status before each send to support pause/resume.
 * Prevents duplicate messages by checking the messages table before sending.
 */
export async function processCampaignJobs(campaignId: string, userId: string): Promise<void> {
  const admin = getAdminClient();
  const { sendPacingMs } = await getUserSettings(userId);

  log.info("Starting campaign", { campaignId });

  while (true) {
    // Re-fetch campaign status on every iteration to detect pause/stop
    const { data: campaign } = await admin
      .from("campaigns")
      .select("id,message_template,campaign_type,status,sender_account_id,send_delay_ms")
      .eq("id", campaignId)
      .eq("user_id", userId)
      .maybeSingle();

    if (!campaign || campaign.status !== "running") {
      log.info("Stopping - campaign not running", { campaignId, status: campaign?.status ?? "missing" });
      break;
    }

    // Pick next pending job
    const { data: job } = await admin
      .from("jobs")
      .select("id,lead_id,attempts")
      .eq("campaign_id", campaignId)
      .eq("user_id", userId)
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!job) {
      // No more pending jobs — mark campaign as completed
      log.info("Campaign complete - no more pending jobs", { campaignId });
      await admin
        .from("campaigns")
        .update({ status: "completed", updated_at: new Date().toISOString() })
        .eq("id", campaignId)
        .eq("user_id", userId);
      await logActivity(userId, campaignId, "campaign_completed", "Campaign completed - all jobs processed.");
      break;
    }

    // Optimistic lock: mark job as "processing" only if it's still "pending"
    const { data: locked } = await admin
      .from("jobs")
      .update({ status: "processing", updated_at: new Date().toISOString() })
      .eq("id", job.id)
      .eq("status", "pending")
      .select("id");

    if (!locked || locked.length === 0) {
      // Another process grabbed it, skip
      continue;
    }

    await attemptSendForJob(admin, userId, campaign, job);

    // Delay between sends — per-campaign override, falling back to the user's
    // global pacing default (~1 DM/sec).
    const delayMs = campaign.send_delay_ms ?? sendPacingMs;
    await new Promise((r) => setTimeout(r, delayMs));
  }

  log.info("Processor stopped", { campaignId });
}
