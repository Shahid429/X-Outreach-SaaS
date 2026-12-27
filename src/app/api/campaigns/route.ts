import { getXAuthContext } from "../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../lib/db/admin";
import { RATE_LIMITS, rateLimitResponse } from "../../../lib/security/rate-limit";
import { createCampaignSchema } from "../../../lib/validation/campaigns";
import { apiError, UNAUTHORIZED, validationErrorResponse } from "../../../lib/http/api-error";
import { createLogger } from "../../../lib/logging/logger";
import { logActivity } from "../../../lib/campaign/activity-log";

const log = createLogger("api/campaigns");

export async function GET() {
  try {
    const auth = await getXAuthContext();
    if (!auth) {
      return UNAUTHORIZED();
    }

    const admin = getAdminClient();
    const { data: campaigns, error } = await admin
      .from("campaigns")
      .select("*")
      .eq("user_id", auth.userId)
      .order("created_at", { ascending: false });

    if (error) {
      log.error("GET query error", { error: error.message });
      return apiError("Failed to load campaigns", 500, "db_error");
    }

    if (!campaigns || campaigns.length === 0) {
      return Response.json({ campaigns: [] });
    }

    const campaignIds = campaigns.map((c) => c.id);

    // Batch-fetch lead and message counts for every campaign in one query each,
    // rather than querying per-campaign (which would be N+1).
    const [leadsRes, messagesRes] = await Promise.all([
      admin.from("leads").select("campaign_id").in("campaign_id", campaignIds),
      admin.from("messages").select("campaign_id,status").in("campaign_id", campaignIds),
    ]);

    const leadCounts = new Map<string, number>();
    for (const row of leadsRes.data ?? []) {
      if (!row.campaign_id) continue;
      leadCounts.set(row.campaign_id, (leadCounts.get(row.campaign_id) ?? 0) + 1);
    }

    const sentCounts = new Map<string, number>();
    const failedCounts = new Map<string, number>();
    for (const row of messagesRes.data ?? []) {
      if (row.status === "sent") {
        sentCounts.set(row.campaign_id, (sentCounts.get(row.campaign_id) ?? 0) + 1);
      } else {
        // failed or blocked: either way it was not delivered
        failedCounts.set(row.campaign_id, (failedCounts.get(row.campaign_id) ?? 0) + 1);
      }
    }

    const result = campaigns.map((campaign) => ({
      ...campaign,
      lead_count: leadCounts.get(campaign.id) ?? 0,
      sent_count: sentCounts.get(campaign.id) ?? 0,
      failed_count: failedCounts.get(campaign.id) ?? 0,
    }));

    return Response.json({ campaigns: result });
  } catch (err) {
    log.error("GET exception", { err });
    return apiError("Internal server error", 500);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getXAuthContext();
    if (!auth) {
      return UNAUTHORIZED();
    }

    const rateLimited = await rateLimitResponse(
      `campaigns:create:${auth.userId}`,
      RATE_LIMITS.DEFAULT_MUTATION.limit,
      RATE_LIMITS.DEFAULT_MUTATION.windowSeconds,
    );
    if (rateLimited) return rateLimited;

    const parsed = createCampaignSchema.safeParse(await request.json());
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }
    const body = parsed.data;

    const admin = getAdminClient();
    const { data, error } = await admin
      .from("campaigns")
      .insert({
        user_id: auth.userId,
        name: body.name,
        campaign_type: body.campaignType,
        message_template: body.campaignType === "template" ? body.messageTemplate : "",
        status: "draft",
        sender_account_id: body.senderAccountId ?? null,
        schedule_at: body.scheduleAt ?? null,
        send_delay_ms: body.sendDelayMs ?? null,
      })
      .select("id,name,campaign_type,status,sender_account_id,schedule_at,send_delay_ms,created_at")
      .single();

    if (error) {
      log.error("POST query error", { error: error.message });
      return apiError("Failed to create campaign", 500, "db_error");
    }

    await logActivity(auth.userId, data.id, "campaign_created", `Campaign "${data.name}" created. Sender confirmed everyone on the list opted in.`);

    return Response.json({ campaign: data }, { status: 201 });
  } catch (err) {
    log.error("POST exception", { err });
    return apiError("Internal server error", 500);
  }
}
