import { getAdminClient } from "../db/admin";
import { decryptToken } from "../security/token-crypto";
import { renderTemplate } from "./template";

async function sendDm(participantId: string, text: string, accessToken: string) {
  const url = `https://api.x.com/2/dm_conversations/with/${encodeURIComponent(participantId)}/messages`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text }),
  });

  if (!response.ok) {
    const body = await response.text();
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

/**
 * Processes pending jobs for a campaign directly from the database.
 * No Redis required. Checks campaign status before each send to support pause/resume.
 * Prevents duplicate messages by checking the messages table before sending.
 */
export async function processCampaignJobs(campaignId: string, userId: string): Promise<void> {
  const admin = getAdminClient();

  console.log(`[processor] Starting campaign ${campaignId}`);

  while (true) {
    // Re-fetch campaign status on every iteration to detect pause
    const { data: campaign } = await admin
      .from("campaigns")
      .select("id,message_template,campaign_type,status,sender_account_id")
      .eq("id", campaignId)
      .eq("user_id", userId)
      .maybeSingle();

    if (!campaign || campaign.status !== "running") {
      console.log(`[processor] Campaign ${campaignId} is ${campaign?.status ?? "missing"}, stopping`);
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
      console.log(`[processor] Campaign ${campaignId} complete — no more pending jobs`);
      await admin
        .from("campaigns")
        .update({ status: "completed", updated_at: new Date().toISOString() })
        .eq("id", campaignId)
        .eq("user_id", userId);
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

    try {
      const [{ data: lead }, { data: senderAccount }] = await Promise.all([
        admin
          .from("leads")
          .select("id,username,display_name,x_user_id,custom_sms")
          .eq("id", job.lead_id)
          .maybeSingle(),
        admin
          .from("x_accounts")
          .select("id,access_token_enc")
          .eq("id", campaign.sender_account_id)
          .eq("user_id", userId)
          .maybeSingle(),
      ]);

      if (!lead || !senderAccount) {
        await admin
          .from("jobs")
          .update({ status: "failed", error: "missing_dependencies", updated_at: new Date().toISOString() })
          .eq("id", job.id);
        continue;
      }

      if (!lead.x_user_id) {
        await admin
          .from("jobs")
          .update({ status: "failed", error: "lead_not_resolved", updated_at: new Date().toISOString() })
          .eq("id", job.id);
        continue;
      }

      // Duplicate check — never send the same campaign DM to the same lead twice
      const { data: existingMsg } = await admin
        .from("messages")
        .select("id")
        .eq("campaign_id", campaignId)
        .eq("lead_id", lead.id)
        .eq("status", "sent")
        .maybeSingle();

      if (existingMsg) {
        console.log(`[processor] Skipping lead ${lead.username} — already sent`);
        await admin
          .from("jobs")
          .update({ status: "sent", updated_at: new Date().toISOString() })
          .eq("id", job.id);
        continue;
      }

      const accessToken = decryptToken(senderAccount.access_token_enc);
      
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
        continue;
      }

      console.log(`[processor] Sending DM to @${lead.username} (${lead.x_user_id})`);
      const dm = await sendDm(lead.x_user_id, messageText, accessToken);
      console.log(`[processor] DM sent to @${lead.username}, event: ${dm.dmEventId}`);

      await admin.from("messages").insert({
        campaign_id: campaignId,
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

      await admin.from("conversations").upsert(
        {
          campaign_id: campaignId,
          lead_id: lead.id,
          sender_account_id: senderAccount.id,
          user_id: userId,
          dm_conversation_id: dm.conversationId,
          last_message_at: new Date().toISOString(),
        },
        { onConflict: "user_id,campaign_id,lead_id,sender_account_id" },
      );
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "unknown_error";
      const attempts = (job.attempts ?? 0) + 1;

      console.error(`[processor] Failed DM for lead ${job.lead_id} (attempt ${attempts}):`, errorMessage);

      if (attempts >= 3) {
        await admin
          .from("jobs")
          .update({ status: "failed", attempts, error: errorMessage, updated_at: new Date().toISOString() })
          .eq("id", job.id);

        await admin.from("messages").insert({
          campaign_id: campaignId,
          lead_id: job.lead_id,
          sender_account_id: campaign.sender_account_id,
          user_id: userId,
          status: "failed",
          error: errorMessage,
        });
      } else {
        // Back to pending for retry
        await admin
          .from("jobs")
          .update({ status: "pending", attempts, updated_at: new Date().toISOString() })
          .eq("id", job.id);
      }
    }

    // Delay between sends — respects X rate limits (~1 DM/sec is safe)
    await new Promise((r) => setTimeout(r, 1200));
  }

  console.log(`[processor] Campaign ${campaignId} processor stopped`);
}
