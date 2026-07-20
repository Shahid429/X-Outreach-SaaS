import { getXAuthContext } from "../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../lib/db/admin";
import { apiError, UNAUTHORIZED } from "../../../lib/http/api-error";
import { createLogger } from "../../../lib/logging/logger";

const log = createLogger("api/messages");

export async function GET() {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const admin = getAdminClient();

  // Fetch messages for the user
  const { data: messages, error: messagesError } = await admin
    .from("messages")
    .select("id,campaign_id,lead_id,sender_account_id,dm_event_id,dm_conversation_id,status,sent_at,error,created_at")
    .eq("user_id", auth.userId)
    .order("created_at", { ascending: false })
    .limit(250);

  if (messagesError) {
    log.error("Query error", { error: messagesError.message });
    return apiError("Failed to load messages", 500, "db_error");
  }

  if (!messages || messages.length === 0) {
    return Response.json({ messages: [] });
  }

  // Get unique campaign and lead IDs
  const campaignIds = [...new Set(messages.map((m) => m.campaign_id))];
  const leadIds = [...new Set(messages.map((m) => m.lead_id))];

  // Fetch campaigns and leads in bulk
  const [campaignsResult, leadsResult] = await Promise.all([
    admin.from("campaigns").select("id,name").in("id", campaignIds),
    admin.from("leads").select("id,username").in("id", leadIds),
  ]);

  // Create lookup maps
  const campaignMap = new Map((campaignsResult.data || []).map((c) => [c.id, c.name]));
  const leadMap = new Map((leadsResult.data || []).map((l) => [l.id, l.username]));

  // Transform messages with joined data
  const result = messages.map((msg) => ({
    id: msg.id,
    campaign_id: msg.campaign_id,
    lead_id: msg.lead_id,
    dm_event_id: msg.dm_event_id,
    dm_conversation_id: msg.dm_conversation_id,
    status: msg.status,
    sent_at: msg.sent_at,
    error: msg.error,
    created_at: msg.created_at,
    campaign_name: campaignMap.get(msg.campaign_id) || "Unknown",
    lead_username: leadMap.get(msg.lead_id) || "Unknown",
  }));

  return Response.json({ messages: result });
}
