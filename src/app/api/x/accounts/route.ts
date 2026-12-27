import { getXAuthContext } from "../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../lib/db/admin";
import { apiError, UNAUTHORIZED } from "../../../../lib/http/api-error";
import { getXChatConfig, hasChatScopes } from "../../../../lib/x/chat";
import { createLogger } from "../../../../lib/logging/logger";

const log = createLogger("api/x/accounts");

function tokenStatus(tokenExpiresAt: string | null): "valid" | "expiring" | "expired" | "unknown" {
  if (!tokenExpiresAt) return "unknown";
  const msUntilExpiry = new Date(tokenExpiresAt).getTime() - Date.now();
  if (msUntilExpiry <= 0) return "expired";
  if (msUntilExpiry <= 24 * 60 * 60 * 1000) return "expiring"; // within 24h
  return "valid";
}

export async function GET() {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("x_accounts")
    .select("id,x_user_id,username,display_name,profile_image,created_at,is_active,token_expires_at,scopes")
    .eq("user_id", auth.userId)
    .order("created_at", { ascending: true });

  if (error) {
    log.error("Query error", { error: error.message });
    return apiError("Failed to load X accounts", 500, "db_error");
  }

  const accounts = data ?? [];
  if (accounts.length === 0) {
    return Response.json({ accounts: [] });
  }

  const accountIds = accounts.map((a) => a.id);
  const { data: campaignRows } = await admin
    .from("campaigns")
    .select("sender_account_id")
    .eq("user_id", auth.userId)
    .in("sender_account_id", accountIds);

  const campaignCounts = new Map<string, number>();
  for (const row of campaignRows ?? []) {
    if (!row.sender_account_id) continue;
    campaignCounts.set(row.sender_account_id, (campaignCounts.get(row.sender_account_id) ?? 0) + 1);
  }

  const chatOn = getXChatConfig() !== null;
  const result = accounts.map(({ scopes, ...account }) => ({
    ...account,
    needs_reconnect: chatOn && account.is_active && !hasChatScopes(scopes),
    token_status: account.is_active ? tokenStatus(account.token_expires_at) : "disconnected",
    campaign_count: campaignCounts.get(account.id) ?? 0,
  }));

  return Response.json({ accounts: result });
}

export async function POST() {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  return Response.json({
    connectUrl: "/api/x/auth/start",
    message: "Redirect user to connectUrl to add another X account.",
  });
}
