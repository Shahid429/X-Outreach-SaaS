import { getXAuthContext } from "../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../lib/db/admin";

export async function GET() {
  const auth = await getXAuthContext();
  if (!auth) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("x_accounts")
    .select("id,x_user_id,username,display_name,profile_image,created_at,is_active")
    .eq("user_id", auth.userId)
    .order("created_at", { ascending: true });

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ accounts: data ?? [] });
}

export async function POST() {
  const auth = await getXAuthContext();
  if (!auth) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  return Response.json({
    connectUrl: "/api/x/auth/start",
    message: "Redirect user to connectUrl to add another X account.",
  });
}
