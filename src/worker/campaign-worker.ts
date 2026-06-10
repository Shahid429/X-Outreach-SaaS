import { Worker } from "bullmq";
import { getAdminClient } from "../lib/db/admin";
import { decryptToken } from "../lib/security/token-crypto";
import { CAMPAIGN_QUEUE_NAME } from "../lib/queue/campaign-queue";
import { renderTemplate } from "../lib/campaign/template";

type JobData = {
  campaignId: string;
  leadId: string;
  senderAccountId: string;
  userId: string;
};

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

async function run() {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    throw new Error("REDIS_URL is not configured.");
  }

  const connection = {
    url: redisUrl,
    maxRetriesPerRequest: null,
  };

  const worker = new Worker(
    CAMPAIGN_QUEUE_NAME,
    async (job) => {
      const data = job.data as JobData;
      const admin = getAdminClient();

      const [{ data: campaign }, { data: lead }, { data: senderAccount }] = await Promise.all([
        admin
          .from("campaigns")
          .select("id,message_template,status")
          .eq("id", data.campaignId)
          .eq("user_id", data.userId)
          .maybeSingle(),
        admin
          .from("leads")
          .select("id,username,display_name,x_user_id")
          .eq("id", data.leadId)
          .eq("user_id", data.userId)
          .maybeSingle(),
        admin
          .from("x_accounts")
          .select("id,access_token_enc")
          .eq("id", data.senderAccountId)
          .eq("user_id", data.userId)
          .maybeSingle(),
      ]);

      if (!campaign || !lead || !senderAccount) {
        throw new Error("job_dependencies_missing");
      }

      if (!lead.x_user_id) {
        throw new Error("lead_not_resolved");
      }

      const accessToken = decryptToken(senderAccount.access_token_enc);
      const messageText = renderTemplate(campaign.message_template, {
        username: lead.username,
        display_name: lead.display_name,
      });

      const dm = await sendDm(lead.x_user_id, messageText, accessToken);

      await admin.from("messages").insert({
        campaign_id: campaign.id,
        lead_id: lead.id,
        sender_account_id: senderAccount.id,
        user_id: data.userId,
        dm_event_id: dm.dmEventId,
        dm_conversation_id: dm.conversationId,
        status: "sent",
        sent_at: new Date().toISOString(),
      });

      await admin
        .from("jobs")
        .update({ status: "sent", attempts: job.attemptsMade, updated_at: new Date().toISOString() })
        .eq("campaign_id", campaign.id)
        .eq("lead_id", lead.id)
        .eq("user_id", data.userId)
        .eq("status", "pending");

      await admin.from("conversations").upsert(
        {
          campaign_id: campaign.id,
          lead_id: lead.id,
          sender_account_id: senderAccount.id,
          user_id: data.userId,
          dm_conversation_id: dm.conversationId,
          last_message_at: new Date().toISOString(),
        },
        { onConflict: "user_id,campaign_id,lead_id,sender_account_id" },
      );
    },
    { connection, concurrency: 4 },
  );

  worker.on("failed", async (job, error) => {
    if (!job) return;
    const data = job.data as JobData;
    const admin = getAdminClient();

    await admin.from("jobs").update({
      status: "failed",
      attempts: job.attemptsMade,
      error: error.message,
      updated_at: new Date().toISOString(),
    })
      .eq("campaign_id", data.campaignId)
      .eq("lead_id", data.leadId)
      .eq("user_id", data.userId)
      .eq("status", "pending");

    await admin.from("messages").insert({
      campaign_id: data.campaignId,
      lead_id: data.leadId,
      sender_account_id: data.senderAccountId,
      user_id: data.userId,
      status: "failed",
      error: error.message,
    });
  });

  console.log(`[worker] listening on queue: ${CAMPAIGN_QUEUE_NAME}`);
}

run().catch((error) => {
  console.error("[worker] startup failure", error);
  process.exit(1);
});
