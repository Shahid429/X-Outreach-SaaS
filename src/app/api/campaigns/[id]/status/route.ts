import { getXAuthContext } from "../../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../../lib/db/admin";

export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await getXAuthContext();
  if (!auth) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const admin = getAdminClient();

  const [campaignRes, jobCountsRes, messageCountsRes] = await Promise.all([
    admin.from("campaigns").select("id,status,updated_at").eq("id", id).eq("user_id", auth.userId).single(),
    admin.from("jobs").select("status").eq("campaign_id", id).eq("user_id", auth.userId),
    admin.from("messages").select("status").eq("campaign_id", id).eq("user_id", auth.userId),
  ]);

  if (!campaignRes.data) return Response.json({ error: "Campaign not found" }, { status: 404 });

  const jobs = jobCountsRes.data ?? [];
  const messages = messageCountsRes.data ?? [];

  return Response.json({
    campaign_status: campaignRes.data.status,
    last_updated: campaignRes.data.updated_at,
    jobs: {
      pending: jobs.filter((j: any) => j.status === "pending").length,
      processing: jobs.filter((j: any) => j.status === "processing").length,
      sent: jobs.filter((j: any) => j.status === "sent").length,
      failed: jobs.filter((j: any) => j.status === "failed").length,
      total: jobs.length,
    },
    messages: {
      sent: messages.filter((m: any) => m.status === "sent").length,
      failed: messages.filter((m: any) => m.status === "failed").length,
    },
  });
}
