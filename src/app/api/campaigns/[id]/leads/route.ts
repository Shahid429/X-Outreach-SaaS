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

    // Fetch all leads for campaign including resolution data
    const { data: leads, error: leadsError } = await admin
      .from("leads")
      .select("id,username,display_name,x_user_id,custom_sms,status,failure_reason")
      .eq("campaign_id", id)
      .order("created_at", { ascending: false });

    if (leadsError) {
      return Response.json({ error: "Failed to fetch leads", details: leadsError.message }, { status: 500 });
    }

    if (!leads || leads.length === 0) {
      return Response.json({ leads: [] });
    }

    const leadIds = leads.map((l: any) => l.id);

    // Fetch messages, conversations, and jobs in parallel
    const [messagesRes, conversationsRes, jobsRes] = await Promise.all([
      admin.from("messages").select("lead_id,status,sent_at,error").eq("campaign_id", id).in("lead_id", leadIds),
      admin.from("conversations").select("lead_id").eq("campaign_id", id).in("lead_id", leadIds),
      admin.from("jobs").select("lead_id,status,attempts,error").eq("campaign_id", id).in("lead_id", leadIds),
    ]);

    // Build lookup maps
    const messageMap = new Map<string, any>();
    (messagesRes.data || []).forEach((msg: any) => {
      if (!messageMap.has(msg.lead_id)) {
        messageMap.set(msg.lead_id, msg);
      }
    });

    const replySet = new Set((conversationsRes.data || []).map((c: any) => c.lead_id));

    const jobMap = new Map<string, any>();
    (jobsRes.data || []).forEach((j: any) => jobMap.set(j.lead_id, j));

    // Transform leads with full status information
    const result = leads.map((lead: any) => {
      const message = messageMap.get(lead.id);
      const job = jobMap.get(lead.id);

      // Priority: message status > unresolved > job status > pending
      let displayStatus: string;
      if (message) {
        displayStatus = message.status;
      } else if (!lead.x_user_id) {
        displayStatus = "unresolved";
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
        has_reply: replySet.has(lead.id),
        job_attempts: job?.attempts ?? 0,
      };
    });

    return Response.json({ leads: result });
  } catch (err) {
    console.error(`[GET /api/campaigns/${id}/leads] Error:`, err);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
