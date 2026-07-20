import { z } from "zod";
import { getXAuthContext } from "../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../lib/db/admin";
import { RATE_LIMITS, rateLimitResponse } from "../../../../lib/security/rate-limit";
import { apiError, UNAUTHORIZED, validationErrorResponse } from "../../../../lib/http/api-error";
import { createLogger } from "../../../../lib/logging/logger";

const log = createLogger("api/campaigns/bulk-delete");

const bulkDeleteSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
});

// Shared by both "Delete selected" (a specific set of ids) and "Delete all"
// (the frontend selects every visible campaign id and calls this same route) -
// there is no separate "delete all" endpoint.
export async function POST(request: Request) {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const rateLimited = await rateLimitResponse(
    `campaigns:bulk-delete:${auth.userId}`,
    RATE_LIMITS.DEFAULT_MUTATION.limit,
    RATE_LIMITS.DEFAULT_MUTATION.windowSeconds,
  );
  if (rateLimited) return rateLimited;

  const parsed = bulkDeleteSchema.safeParse(await request.json());
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  const admin = getAdminClient();
  const { error, count } = await admin
    .from("campaigns")
    .delete({ count: "exact" })
    .eq("user_id", auth.userId)
    .in("id", parsed.data.ids);

  if (error) {
    log.error("Bulk delete query error", { error: error.message });
    return apiError("Failed to delete campaigns", 500, "db_error");
  }

  return Response.json({ deleted: count ?? 0 });
}
