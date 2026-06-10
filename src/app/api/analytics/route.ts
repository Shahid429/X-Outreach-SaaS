import { getXAuthContext } from "../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../lib/db/admin";

export async function GET() {
  const auth = await getXAuthContext();
  if (!auth) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const admin = getAdminClient();

  const [accounts, campaigns, leads, jobs, messages, replies] = await Promise.all([
    admin.from("x_accounts").select("id", { count: "exact", head: true }).eq("user_id", auth.userId),
    admin.from("campaigns").select("id", { count: "exact", head: true }).eq("user_id", auth.userId),
    admin.from("leads").select("id", { count: "exact", head: true }).eq("user_id", auth.userId),
    admin.from("jobs").select("id", { count: "exact", head: true }).eq("user_id", auth.userId),
    admin
      .from("messages")
      .select("id,status", { count: "exact" })
      .eq("user_id", auth.userId)
      .limit(10000),
    admin.from("conversations").select("id", { count: "exact", head: true }).eq("user_id", auth.userId),
  ]);

  const messageRows = (messages.data ?? []) as Array<{ status: string }>;

  return Response.json({
    connectedAccounts: accounts.count ?? 0,
    campaigns: campaigns.count ?? 0,
    leads: leads.count ?? 0,
    jobs: jobs.count ?? 0,
    messagesSent: messageRows.filter((m) => m.status === "sent").length,
    messagesFailed: messageRows.filter((m) => m.status === "failed").length,
    repliesTracked: replies.count ?? 0,
  });
}
