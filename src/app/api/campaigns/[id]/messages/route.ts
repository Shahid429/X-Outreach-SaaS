import { getXAuthContext } from "../../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../../lib/db/admin";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await getXAuthContext();
  if (!auth) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const admin = getAdminClient();

  try {
    // Verify campaign belongs to user
    const { data: campaign, error: campaignError } = await admin
      .from("campaigns")
      .select("id,message_template")
      .eq("id", id)
      .eq("user_id", auth.userId)
      .single();

    if (campaignError || !campaign) {
      return Response.json({ error: "Campaign not found" }, { status: 404 });
    }

    // Fetch messages with lead information
    const { data: messages, error: messagesError } = await admin
      .from("messages")
      .select("id,lead_id,status,sent_at,error,dm_event_id")
      .eq("campaign_id", id)
      .order("sent_at", { ascending: false })
      .limit(250);

    if (messagesError) {
      return Response.json(
        { error: "Failed to fetch messages" },
        { status: 500 }
      );
    }

    if (!messages || messages.length === 0) {
      return Response.json({ messages: [] });
    }

    // Fetch lead information
    const leadIds = [...new Set(messages.map((m: any) => m.lead_id))];
    const { data: leads, error: leadsError } = await admin
      .from("leads")
      .select("id,username,display_name")
      .in("id", leadIds);

    if (leadsError) {
      return Response.json(
        { error: "Failed to fetch lead information" },
        { status: 500 }
      );
    }

    // Create lookup map
    const leadMap = new Map<string, any>(
      (leads || []).map((l: any) => [l.id, l])
    );

    // Transform messages with lead information
    const result = messages.map((msg: any) => {
      const lead = leadMap.get(msg.lead_id);
      return {
        id: msg.id,
        lead_username: lead?.username || "unknown",
        lead_display_name: lead?.display_name || lead?.username || "Unknown",
        message_content: campaign.message_template,
        status: msg.status,
        sent_at: msg.sent_at,
        error: msg.error,
        dm_event_id: msg.dm_event_id,
      };
    });

    return Response.json({ messages: result });
  } catch (err) {
    return Response.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
