import { getXAuthContext } from "../../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../../lib/db/admin";

type RouteParams = {
  params: Promise<{ id: string }>;
};

export async function POST(_: Request, { params }: RouteParams) {
  const auth = await getXAuthContext();
  if (!auth) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const admin = getAdminClient();
  const { error } = await admin
    .from("campaigns")
    .update({ status: "running", updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", auth.userId);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ status: "running" });
}
