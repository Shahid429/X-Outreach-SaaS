import { getXAuthContext } from "../../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../../lib/db/admin";
import { apiError, UNAUTHORIZED } from "../../../../../lib/http/api-error";
import { createLogger } from "../../../../../lib/logging/logger";

const log = createLogger("api/campaigns/:id/activity");

type RouteParams = {
  params: Promise<{ id: string }>;
};

export async function GET(_: Request, { params }: RouteParams) {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const { id } = await params;
  const admin = getAdminClient();

  const { data: campaign } = await admin
    .from("campaigns")
    .select("id")
    .eq("id", id)
    .eq("user_id", auth.userId)
    .maybeSingle();

  if (!campaign) {
    return apiError("Campaign not found", 404, "not_found");
  }

  const { data, error } = await admin
    .from("activity_log")
    .select("id,event_type,message,metadata,created_at")
    .eq("campaign_id", id)
    .eq("user_id", auth.userId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    log.error("Query error", { campaignId: id, error: error.message });
    return apiError("Failed to load activity log", 500, "db_error");
  }

  return Response.json({ events: data ?? [] });
}
