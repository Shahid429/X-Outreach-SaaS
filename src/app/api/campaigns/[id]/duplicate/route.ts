import { getXAuthContext } from "../../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../../lib/db/admin";
import { RATE_LIMITS, rateLimitResponse } from "../../../../../lib/security/rate-limit";
import { apiError, UNAUTHORIZED } from "../../../../../lib/http/api-error";
import { createLogger } from "../../../../../lib/logging/logger";
import { logActivity } from "../../../../../lib/campaign/activity-log";

const log = createLogger("api/campaigns/:id/duplicate");

type RouteParams = {
  params: Promise<{ id: string }>;
};

// Clones a campaign and its leads into a fresh draft, ready to relaunch to the
// same audience. Does NOT copy jobs/messages -- duplicating is meant to give a
// clean, unsent run, not a copy of send history.
export async function POST(_: Request, { params }: RouteParams) {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const rateLimited = await rateLimitResponse(
    `campaigns:duplicate:${auth.userId}`,
    RATE_LIMITS.DEFAULT_MUTATION.limit,
    RATE_LIMITS.DEFAULT_MUTATION.windowSeconds,
  );
  if (rateLimited) return rateLimited;

  const { id } = await params;
  const admin = getAdminClient();

  const { data: source, error: sourceError } = await admin
    .from("campaigns")
    .select("id,name,campaign_type,message_template,sender_account_id,send_delay_ms")
    .eq("id", id)
    .eq("user_id", auth.userId)
    .maybeSingle();

  if (sourceError) {
    log.error("Source fetch error", { campaignId: id, error: sourceError.message });
    return apiError("Failed to load campaign", 500, "db_error");
  }
  if (!source) {
    return apiError("Campaign not found", 404, "not_found");
  }

  const { data: newCampaign, error: insertError } = await admin
    .from("campaigns")
    .insert({
      user_id: auth.userId,
      name: `${source.name} (copy)`,
      campaign_type: source.campaign_type,
      message_template: source.message_template,
      status: "draft",
      sender_account_id: source.sender_account_id,
      schedule_at: null,
      send_delay_ms: source.send_delay_ms,
    })
    .select("*")
    .single();

  if (insertError || !newCampaign) {
    log.error("Insert error", { campaignId: id, error: insertError?.message });
    return apiError("Failed to duplicate campaign", 500, "db_error");
  }

  const { data: sourceLeads, error: leadsError } = await admin
    .from("leads")
    .select("*")
    .eq("campaign_id", id)
    .eq("user_id", auth.userId);

  if (leadsError) {
    log.error("Leads fetch error", { campaignId: id, error: leadsError.message });
    return apiError("Campaign duplicated, but failed to copy leads", 500, "db_error");
  }

  if (sourceLeads && sourceLeads.length > 0) {
    const clonedLeads = sourceLeads.map((lead) => ({
      user_id: auth.userId,
      campaign_id: newCampaign.id,
      username: lead.username,
      x_user_id: lead.x_user_id,
      display_name: lead.display_name,
      custom_sms: lead.custom_sms,
      status: lead.status,
      failure_reason: lead.failure_reason,
      // Absent until the X Chat migration is applied.
      ...("chat_type" in lead ? { chat_type: lead.chat_type } : {}),
    }));

    const { error: insertLeadsError } = await admin.from("leads").insert(clonedLeads);
    if (insertLeadsError) {
      log.error("Leads insert error", { campaignId: id, error: insertLeadsError.message });
      return apiError("Campaign duplicated, but failed to copy leads", 500, "db_error");
    }
  }

  await logActivity(
    auth.userId,
    newCampaign.id,
    "campaign_duplicated",
    `Duplicated from "${source.name}".`,
    { sourceCampaignId: id },
  );

  return Response.json({ campaign: newCampaign }, { status: 201 });
}
