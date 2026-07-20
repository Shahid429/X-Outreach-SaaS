import { getXAuthContext } from "../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../lib/db/admin";
import { RATE_LIMITS, rateLimitResponse } from "../../../../lib/security/rate-limit";
import { updateCampaignSchema } from "../../../../lib/validation/campaigns";
import { apiError, UNAUTHORIZED, validationErrorResponse } from "../../../../lib/http/api-error";
import { createLogger } from "../../../../lib/logging/logger";
import { logActivity } from "../../../../lib/campaign/activity-log";

const log = createLogger("api/campaigns/:id");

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
  const { data, error } = await admin
    .from("campaigns")
    .select("*")
    .eq("id", id)
    .eq("user_id", auth.userId)
    .maybeSingle();

  if (error) {
    log.error("GET query error", { campaignId: id, error: error.message });
    return apiError("Failed to load campaign", 500, "db_error");
  }
  if (!data) {
    return apiError("Campaign not found", 404, "not_found");
  }

  return Response.json({ campaign: data });
}

export async function PATCH(request: Request, { params }: RouteParams) {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const rateLimited = await rateLimitResponse(
    `campaigns:update:${auth.userId}`,
    RATE_LIMITS.DEFAULT_MUTATION.limit,
    RATE_LIMITS.DEFAULT_MUTATION.windowSeconds,
  );
  if (rateLimited) return rateLimited;

  const { id } = await params;

  const parsed = updateCampaignSchema.safeParse(await request.json());
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }
  const body = parsed.data;

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (body.name !== undefined) updates.name = body.name;
  if (body.messageTemplate !== undefined) updates.message_template = body.messageTemplate;
  if (body.status !== undefined) updates.status = body.status;
  if (body.senderAccountId !== undefined) updates.sender_account_id = body.senderAccountId;
  if (body.scheduleAt !== undefined) updates.schedule_at = body.scheduleAt;
  if (body.sendDelayMs !== undefined) updates.send_delay_ms = body.sendDelayMs;

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("campaigns")
    .update(updates)
    .eq("id", id)
    .eq("user_id", auth.userId)
    .select("*")
    .maybeSingle();

  if (error) {
    log.error("PATCH query error", { campaignId: id, error: error.message });
    return apiError("Failed to update campaign", 500, "db_error");
  }
  if (!data) {
    return apiError("Campaign not found", 404, "not_found");
  }

  // The generic PATCH route is currently only used by the UI to cancel a
  // scheduled (queued) campaign back to draft - other lifecycle transitions
  // (start/pause/resume/stop) go through their own dedicated routes, which log
  // their own activity events.
  if (body.status === "draft") {
    await logActivity(auth.userId, id, "campaign_schedule_cancelled", "Scheduled start cancelled.");
  }

  return Response.json({ campaign: data });
}

export async function DELETE(_: Request, { params }: RouteParams) {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const rateLimited = await rateLimitResponse(
    `campaigns:delete:${auth.userId}`,
    RATE_LIMITS.DEFAULT_MUTATION.limit,
    RATE_LIMITS.DEFAULT_MUTATION.windowSeconds,
  );
  if (rateLimited) return rateLimited;

  const { id } = await params;
  const admin = getAdminClient();
  const { error } = await admin.from("campaigns").delete().eq("id", id).eq("user_id", auth.userId);

  if (error) {
    log.error("DELETE query error", { campaignId: id, error: error.message });
    return apiError("Failed to delete campaign", 500, "db_error");
  }

  return Response.json({ ok: true });
}
