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
      .select("id")
      .eq("id", id)
      .eq("user_id", auth.userId)
      .single();

    if (campaignError || !campaign) {
      return Response.json({ error: "Campaign not found" }, { status: 404 });
    }

    // Fetch all leads for campaign
    const { data: leads, error: leadsError } = await admin
      .from("leads")
      .select("id,username,display_name")
      .eq("campaign_id", id)
      .order("created_at", { ascending: false });

    if (leadsError) {
      return Response.json(
        { error: "Failed to fetch leads" },
        { status: 500 }
      );
    }

    if (!leads || leads.length === 0) {
      return Response.json({ leads: [] });
    }

    // Fetch messages for all leads
    const leadIds = leads.map((l: any) => l.id);
    const { data: messages, error: messagesError } = await admin
      .from("messages")
      .select("lead_id,status,sent_at,error")
      .eq("campaign_id", id)
      .in("lead_id", leadIds);

    if (messagesError) {
      return Response.json(
        { error: "Failed to fetch messages" },
        { status: 500 }
      );
    }

    // Fetch conversations (replies)
    const { data: conversations, error: convsError } = await admin
      .from("conversations")
      .select("lead_id")
      .eq("campaign_id", id)
      .in("lead_id", leadIds);

    if (convsError) {
      return Response.json(
        { error: "Failed to fetch conversations" },
        { status: 500 }
      );
    }

    // Create lookup maps
    const messageMap = new Map<string, any>();
    (messages || []).forEach((msg: any) => {
      if (!messageMap.has(msg.lead_id)) {
        messageMap.set(msg.lead_id, {
          status: msg.status,
          sent_at: msg.sent_at,
          error: msg.error,
        });
      }
    });

    const replySet = new Set((conversations || []).map((c: any) => c.lead_id));

    // Transform leads with message status
    const result = leads.map((lead: any) => {
      const message = messageMap.get(lead.id);
      return {
        lead_id: lead.id,
        username: lead.username,
        display_name: lead.display_name || lead.username,
        x_url: `https://x.com/${lead.username}`,
        message_status: message?.status || "pending",
        sent_at: message?.sent_at,
        error: message?.error,
        has_reply: replySet.has(lead.id),
      };
    });

    return Response.json({ leads: result });
  } catch (err) {
    return Response.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
