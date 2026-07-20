import { getXAuthContext } from "../../../../../../../lib/auth/x-auth-context";
import { manualSendToLead } from "../../../../../../../lib/campaign/manual-send";
import { RATE_LIMITS, rateLimitResponse } from "../../../../../../../lib/security/rate-limit";
import { apiError, UNAUTHORIZED } from "../../../../../../../lib/http/api-error";
import { logActivity } from "../../../../../../../lib/campaign/activity-log";

type RouteParams = {
  params: Promise<{ id: string; leadId: string }>;
};

export async function POST(_: Request, { params }: RouteParams) {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const rateLimited = await rateLimitResponse(
    `leads:manual-retry:${auth.userId}`,
    RATE_LIMITS.MANUAL_SEND.limit,
    RATE_LIMITS.MANUAL_SEND.windowSeconds,
  );
  if (rateLimited) return rateLimited;

  const { id: campaignId, leadId } = await params;

  const result = await manualSendToLead(campaignId, auth.userId, leadId, { requireRetryable: true });
  if (!result.ok) {
    return apiError(result.error, result.code === "not_found" ? 404 : 400, result.code);
  }

  await logActivity(auth.userId, campaignId, "lead_manual_retry", "Manual retry triggered.", { leadId });

  return Response.json({ ok: true });
}
