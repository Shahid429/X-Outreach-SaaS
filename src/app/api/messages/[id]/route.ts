import { getXAuthContext } from "../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../lib/db/admin";
import { apiError, UNAUTHORIZED } from "../../../../lib/http/api-error";
import { createLogger } from "../../../../lib/logging/logger";

const log = createLogger("api/messages/:id");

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
    .from("messages")
    .select("*")
    .eq("id", id)
    .eq("user_id", auth.userId)
    .maybeSingle();

  if (error) {
    log.error("Query error", { messageId: id, error: error.message });
    return apiError("Failed to load message", 500, "db_error");
  }
  if (!data) {
    return apiError("Message not found", 404, "not_found");
  }

  return Response.json({ message: data });
}
