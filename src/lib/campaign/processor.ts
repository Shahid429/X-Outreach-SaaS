import { getAdminClient } from "../db/admin";
import { renderTemplate } from "./template";
import { xApiFetch } from "../x/client";
import { forceRefreshAccessToken, getValidAccessToken } from "../x/account-store";
import { getXChatConfig, hasChatScopes, sendChatMessage, type XChatConfig } from "../x/chat";
import { toXSendError, XSendError } from "../x/errors";
import { getDoNotContact, getUserSettings } from "../settings/user-settings";
import { createLogger } from "../logging/logger";
import { logActivity } from "./activity-log";

const log = createLogger("processor");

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
    log.warn("X rejected a DM", { status: response.status, body });
    throw toXSendError(response.status, body, response.headers);
  }

  const payload = (await response.json()) as {
    data?: { dm_event_id?: string; dm_conversation_id?: string };
  };

  return {
    dmEventId: payload.data?.dm_event_id ?? null,
    conversationId: payload.data?.dm_conversation_id ?? null,
  };
}

type Delivery = {
  recipientId: string;
  text: string;
  /** Last known answer from X; may be out of date or missing. */
  recipientUsesChat: boolean;
  sender: { xUserId: string; scopes: string[] };
  chatConfig: XChatConfig | null;
};

/**
 * Sends over encrypted X Chat or a legacy DM. Which one a person can receive
 * changes when they (or X) upgrade their account, so X's refusal is what
 * decides: if it says the other channel is needed, that one is used.
 */
async function deliver({ recipientId, text, recipientUsesChat, sender, chatConfig }: Delivery, accessToken: string) {
  const viaDm = () => sendDm(recipientId, text, accessToken);
  const viaChat = async () => {
    if (!hasChatScopes(sender.scopes)) {
      throw new XSendError("missing_scopes", "This account needs to be reconnected before it can send encrypted messages.");
    }
    const sent = await sendChatMessage({
      config: chatConfig!,
      senderId: sender.xUserId,
      recipientId,
      text,
      accessToken,
    });
    return { dmEventId: sent.eventId, conversationId: sent.conversationId };
  };

  if (!chatConfig) return viaDm();

  const [first, second, switchOn] = recipientUsesChat
    ? ([viaChat, viaDm, "recipient_no_chat"] as const)
    : ([viaDm, viaChat, "chat_required"] as const);
  try {
    return await first();
  } catch (err) {
    if (!(err instanceof XSendError) || err.kind !== switchOn) throw err;
    return second();
  }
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

export type SendOutcome =
  | { status: "sent" }
  | { status: "failed"; error: string }
  /** A sender-side problem that would fail every other lead too. */
  | { status: "halted"; error: XSendError };

/**
 * Attempts exactly one send for one job - no automatic retry loop. Used both by
 * the campaign-wide processing loop below and by the manual send/retry routes
 * (src/lib/campaign/manual-send.ts), so there is one single-attempt-send code
 * path instead of it being duplicated per caller.
 *
 * A failure that concerns this lead is final (no requeue) - retrying a failed
 * lead is an explicit manual action. A sender-side failure (rate limit, credits,
 * revoked access) never reached the lead, so with `keepPendingOnHalt` the job
 * goes back to "pending" for whenever the campaign continues.
 */
export async function attemptSendForJob(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- admin client is intentionally <any>-typed, see src/lib/db/admin.ts
  admin: any,
  userId: string,
  campaign: ProcessorCampaign,
  job: ProcessorJob,
  { keepPendingOnHalt }: { keepPendingOnHalt: boolean },
): Promise<SendOutcome> {
  const finishJob = async (status: "failed" | "cancelled", error: string): Promise<SendOutcome> => {
    await admin.from("jobs").update({ status, error, updated_at: new Date().toISOString() }).eq("id", job.id);
    return { status: "failed", error };
  };

  try {
    const chatConfig = getXChatConfig();
    const [{ data: lead, error: leadError }, { data: senderAccount }] = await Promise.all([
      admin
        .from("leads")
        // chat_type is only needed, and its migration only required, once X Chat is on.
        .select(`id,username,display_name,x_user_id,custom_sms${chatConfig ? ",chat_type" : ""}`)
        .eq("id", job.lead_id)
        .maybeSingle(),
      admin
        .from("x_accounts")
        .select("id,x_user_id,scopes")
        .eq("id", campaign.sender_account_id)
        .eq("user_id", userId)
        .eq("is_active", true)
        .maybeSingle(),
    ]);

    if (leadError) {
      log.error("Couldn't read lead", { leadId: job.lead_id, error: leadError.message });
      throw new XSendError("app_problem", "HypeCraft Labs couldn't read its lead list. Check that the latest database migration is applied, then resume.");
    }
    if (!lead) {
      return finishJob("failed", "This lead no longer exists.");
    }
    if (!senderAccount) {
      throw new XSendError("unauthorized", "The sending X account is disconnected. Reconnect it, then resume.");
    }
    if (!lead.x_user_id) {
      return finishJob("failed", "This username wasn't found on X.");
    }

    // Checked right before sending so an opt-out also stops a running campaign.
    // Throws if the list can't be read: never message someone we can't rule out.
    if ((await getDoNotContact(userId)).has(lead.username.toLowerCase())) {
      return finishJob("cancelled", "On your do-not-contact list.");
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
      return { status: "sent" };
    }

    const accessToken = await getValidAccessToken(senderAccount.id, userId);
    if (!accessToken) {
      throw new XSendError("unauthorized", "This X account's access has expired. Reconnect it, then resume.");
    }

    // Use custom_sms if campaign is custom_message type, otherwise use template
    const messageText = campaign.campaign_type === "custom_message"
      ? (lead.custom_sms || "")
      : renderTemplate(campaign.message_template, {
          username: lead.username,
          display_name: lead.display_name,
        });

    if (!messageText) {
      return finishJob("failed", "This lead has no message text.");
    }

    log.info("Sending DM", { campaignId: campaign.id, username: lead.username, xUserId: lead.x_user_id });
    const delivery: Delivery = {
      recipientId: lead.x_user_id,
      text: messageText,
      recipientUsesChat: lead.chat_type === "encrypted",
      sender: { xUserId: senderAccount.x_user_id, scopes: senderAccount.scopes ?? [] },
      chatConfig,
    };
    let dm;
    try {
      dm = await deliver(delivery, accessToken);
    } catch (sendErr) {
      if (!(sendErr instanceof XSendError) || sendErr.kind !== "unauthorized") {
        throw sendErr;
      }
      // Token may have just been revoked/rotated - force a refresh and retry once.
      const refreshedToken = await forceRefreshAccessToken(senderAccount.id, userId);
      if (!refreshedToken) {
        throw sendErr;
      }
      dm = await deliver(delivery, refreshedToken);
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

    return { status: "sent" };
  } catch (err) {
    const attempts = (job.attempts ?? 0) + 1;
    const sendError = err instanceof XSendError ? err : null;
    const halted = sendError?.scope === "sender";
    const errorMessage = sendError?.message ?? "Something went wrong while sending. Try again.";

    log.error("Failed DM for lead", {
      campaignId: campaign.id,
      leadId: job.lead_id,
      attempts,
      error: err instanceof Error ? err.message : "unknown_error",
    });

    if (sendError && halted && keepPendingOnHalt) {
      await admin
        .from("jobs")
        .update({ status: "pending", updated_at: new Date().toISOString() })
        .eq("id", job.id);
      return { status: "halted", error: sendError };
    }

    await admin
      .from("jobs")
      .update({ status: "failed", attempts, error: errorMessage, updated_at: new Date().toISOString() })
      .eq("id", job.id);

    await admin.from("messages").insert({
      campaign_id: campaign.id,
      lead_id: job.lead_id,
      sender_account_id: campaign.sender_account_id,
      user_id: userId,
      status: sendError?.kind === "recipient_refused" ? "blocked" : "failed",
      error: errorMessage,
    });

    return { status: "failed", error: errorMessage };
  }
}

/**
 * Stops a running campaign after a sender-side failure, leaving unsent jobs
 * pending. A rate limit puts it back to "queued" for when X's window reopens
 * (the cron promoter picks it up); anything else needs the user, so it pauses.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- see attemptSendForJob
async function haltCampaign(admin: any, userId: string, campaignId: string, error: XSendError): Promise<void> {
  const update = error.retryAt
    ? { status: "queued", schedule_at: error.retryAt.toISOString() }
    : { status: "paused" };

  const { data } = await admin
    .from("campaigns")
    .update({ ...update, updated_at: new Date().toISOString() })
    .eq("id", campaignId)
    .eq("user_id", userId)
    .eq("status", "running") // don't override a pause/stop the user made meanwhile
    .select("id");

  if (!data || data.length === 0) return;

  if (error.retryAt) {
    await logActivity(userId, campaignId, "campaign_scheduled", `${error.message} Sending continues when the limit resets.`);
  } else {
    await logActivity(userId, campaignId, "campaign_paused", `Paused: ${error.message}`);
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

    const outcome = await attemptSendForJob(admin, userId, campaign, job, { keepPendingOnHalt: true });
    if (outcome.status === "halted") {
      log.warn("Campaign halted", { campaignId, reason: outcome.error.kind });
      await haltCampaign(admin, userId, campaignId, outcome.error);
      break;
    }

    // Delay between sends — per-campaign override, falling back to the user's
    // global pacing default (~1 DM/sec).
    const delayMs = campaign.send_delay_ms ?? sendPacingMs;
    await new Promise((r) => setTimeout(r, delayMs));
  }

  log.info("Processor stopped", { campaignId });
}
