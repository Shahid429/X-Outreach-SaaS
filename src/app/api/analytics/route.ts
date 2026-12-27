import { getXAuthContext } from "../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../lib/db/admin";
import { UNAUTHORIZED } from "../../../lib/http/api-error";

export async function GET() {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const admin = getAdminClient();

  const count = (table: string) =>
    admin.from(table).select("id", { count: "exact", head: true }).eq("user_id", auth.userId);

  const [accounts, campaigns, leads, jobs, sent, failed, blocked] = await Promise.all([
    count("x_accounts"),
    count("campaigns"),
    count("leads"),
    count("jobs"),
    count("messages").eq("status", "sent"),
    count("messages").eq("status", "failed"),
    count("messages").eq("status", "blocked"),
  ]);

  return Response.json({
    connectedAccounts: accounts.count ?? 0,
    campaigns: campaigns.count ?? 0,
    leads: leads.count ?? 0,
    jobs: jobs.count ?? 0,
    messagesSent: sent.count ?? 0,
    messagesFailed: failed.count ?? 0,
    messagesBlocked: blocked.count ?? 0,
  });
}
