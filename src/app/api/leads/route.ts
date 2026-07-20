import { getXAuthContext } from "../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../lib/db/admin";
import { getPrimarySenderAccount } from "../../../lib/x/account-store";
import { resolveLeadByUsername } from "../../../lib/leads/resolve";
import { RATE_LIMITS, rateLimitResponse } from "../../../lib/security/rate-limit";
import { createLeadSchema } from "../../../lib/validation/leads";
import { apiError, UNAUTHORIZED, validationErrorResponse } from "../../../lib/http/api-error";
import { createLogger } from "../../../lib/logging/logger";

const log = createLogger("api/leads");

export async function GET() {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("leads")
    .select("id,username,x_user_id,display_name,status,failure_reason,created_at")
    .eq("user_id", auth.userId)
    .order("created_at", { ascending: false });

  if (error) {
    log.error("GET query error", { error: error.message });
    return apiError("Failed to load leads", 500, "db_error");
  }

  return Response.json({ leads: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const rateLimited = await rateLimitResponse(
    `leads:create:${auth.userId}`,
    RATE_LIMITS.DEFAULT_MUTATION.limit,
    RATE_LIMITS.DEFAULT_MUTATION.windowSeconds,
  );
  if (rateLimited) return rateLimited;

  const parsed = createLeadSchema.safeParse(await request.json());
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }
  const body = parsed.data;
  const username = body.username.replace(/^@/, "").trim();

  const sender = await getPrimarySenderAccount(auth.userId);
  if (!sender) {
    return apiError("No X account connected. Connect one first.", 400, "no_sender_account");
  }

  const admin = getAdminClient();
  const resolution = await resolveLeadByUsername(username, sender.accessToken);

  const insertPayload: Record<string, unknown> = {
    user_id: auth.userId,
    username,
    display_name: body.displayName ?? username,
    status: "pending",
  };

  if (resolution.ok) {
    insertPayload.x_user_id = resolution.data.xUserId;
    insertPayload.display_name = resolution.data.displayName;
    insertPayload.status = resolution.data.receivesYourDm ? "resolved" : "failed";
    insertPayload.failure_reason = resolution.data.receivesYourDm ? null : "recipient_not_dm_reachable";
  } else {
    insertPayload.status = "failed";
    insertPayload.failure_reason = resolution.error;
  }

  const { data, error } = await admin
    .from("leads")
    .insert(insertPayload)
    .select("id,username,x_user_id,display_name,status,failure_reason,created_at")
    .single();

  if (error) {
    log.error("POST insert error", { error: error.message });
    return apiError("Failed to create lead", 500, "db_error");
  }

  return Response.json({ lead: data }, { status: 201 });
}
