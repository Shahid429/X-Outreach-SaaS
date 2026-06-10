import { getXAuthContext } from "../../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../../lib/db/admin";
import { decryptToken } from "../../../../../lib/security/token-crypto";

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

  if (campaignError || !campaign) {
    return Response.json({ error: "Campaign not found" }, { status: 404 });
  }

  if (!campaign.sender_account_id) {
    return Response.json({ error: "No sender account configured for campaign" }, { status: 400 });
  }

  if (campaign.status !== "draft") {
    return Response.json(
      { error: `Campaign already ${campaign.status}. Cannot start.` },
      { status: 400 }
    );
  }

  // Fetch sender account with encrypted token
  const { data: senderAccount, error: senderError } = await admin
    .from("x_accounts")
    .select("id,access_token_enc,username,x_user_id")
    .eq("id", campaign.sender_account_id)
    .eq("user_id", auth.userId)
    .single();

  if (senderError || !senderAccount) {
    return Response.json({ error: "Sender account not found" }, { status: 404 });
  }

  let senderAccessToken: string;
  try {
    senderAccessToken = decryptToken(senderAccount.access_token_enc);
  } catch (err) {
    console.error("Token decryption failed:", err);
    return Response.json({ error: "Failed to decrypt sender token" }, { status: 500 });
  }

  // Fetch leads for campaign, ordered by creation
  const { data: leads, error: leadsError } = await admin
    .from("leads")
    .select("id,username,x_user_id,display_name")
    .eq("campaign_id", campaignId)
    .eq("user_id", auth.userId)
    .order("created_at", { ascending: true });

  if (leadsError) {
    return Response.json({ error: "Failed to fetch leads" }, { status: 500 });
  }

  if (!leads || leads.length === 0) {
    return Response.json({ error: "No leads in this campaign" }, { status: 400 });
  }

  // Update campaign status to running
  await admin
    .from("campaigns")
    .update({ status: "running", updated_at: new Date().toISOString() })
    .eq("id", campaignId)
    .eq("user_id", auth.userId);

  const results = {
    totalLeads: leads.length,
    sent: 0,
    failed: 0,
    messages: [] as Array<{
      leadId: string;
      username: string;
      status: "sent" | "failed";
      error?: string;
    }>,
  };

  // Process each lead and send DMs
  for (const lead of leads) {
    try {
      let xUserId = lead.x_user_id;

      // Resolve username to x_user_id via X API if not already resolved
      if (!xUserId) {
        try {
          const userLookupRes = await fetch(
            `https://api.x.com/2/users/by/username/${encodeURIComponent(lead.username)}`,
            {
              headers: {
                Authorization: `Bearer ${senderAccessToken}`,
              },
            }
          );

          if (!userLookupRes.ok) {
            const errorBody = await userLookupRes.text();
            console.error(`[X API User Lookup] Status: ${userLookupRes.status}, Body:`, errorBody);
            throw new Error(`User lookup failed: ${userLookupRes.status}${errorBody ? ` - ${errorBody}` : ""}`);
          }

          const userData = await userLookupRes.json();
          xUserId = userData.data?.id;

          if (!xUserId) {
            throw new Error("User not found in X API response");
          }
        } catch (err) {
          const errorMsg = err instanceof Error ? err.message : String(err);
          console.error(`[Username Resolution Error] ${lead.username}:`, errorMsg);
          throw new Error(`Failed to resolve username: ${errorMsg}`);
        }
      }

      // Generate personalized message from template
      let message = campaign.message_template;
      message = message.replace(/\{\{username\}\}/g, lead.username);
      message = message.replace(/\{\{display_name\}\}/g, lead.display_name || lead.username);

      // Send DM via X API
      const dmRes = await fetch("https://api.x.com/2/dm_conversations/with/:participant_id/messages", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${senderAccessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          conversation_type: "Direct Message",
          participant_ids: [xUserId],
          message: {
            text: message,
          },
        }),
      });

      if (!dmRes.ok) {
        const errorData = await dmRes.text();
        throw new Error(`X API error: ${dmRes.status} ${errorData}`);
      }

      const dmData = await dmRes.json();

      // Store message record in database
      const { error: msgError } = await admin.from("messages").insert({
        campaign_id: campaignId,
        lead_id: lead.id,
        sender_account_id: campaign.sender_account_id,
        user_id: auth.userId,
        dm_event_id: dmData.data?.event_id ?? null,
        dm_conversation_id: dmData.data?.dm_conversation_id ?? null,
        status: "sent",
        sent_at: new Date().toISOString(),
      });

      if (msgError) {
        console.error("Failed to store message:", msgError);
      }

      // Update lead to mark as resolved
      await admin
        .from("leads")
        .update({ status: "resolved", x_user_id: xUserId })
        .eq("id", lead.id);

      results.sent++;
      results.messages.push({
        leadId: lead.id,
        username: lead.username,
        status: "sent",
      });
    } catch (err) {
      results.failed++;
      const errorMsg = err instanceof Error ? err.message : "Unknown error";

      // Store failed message record
      const { error: msgError } = await admin.from("messages").insert({
        campaign_id: campaignId,
        lead_id: lead.id,
        sender_account_id: campaign.sender_account_id,
        user_id: auth.userId,
        status: "failed",
        error: errorMsg,
        sent_at: new Date().toISOString(),
      });

      if (msgError) {
        console.error("Failed to store failed message:", msgError);
      }

      // Update lead status to failed
      await admin
        .from("leads")
        .update({ status: "failed", failure_reason: errorMsg })
        .eq("id", lead.id);

      results.messages.push({
        leadId: lead.id,
        username: lead.username,
        status: "failed",
        error: errorMsg,
      });
    }

    // Small delay between sends to avoid rate limiting
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  // Mark campaign as completed
  await admin
    .from("campaigns")
    .update({ status: "completed", updated_at: new Date().toISOString() })
    .eq("id", campaignId)
    .eq("user_id", auth.userId);

  return Response.json(
    {
      message: "Campaign started and completed",
      campaign: campaignId,
      results,
    },
    { status: 200 }
  );
}
