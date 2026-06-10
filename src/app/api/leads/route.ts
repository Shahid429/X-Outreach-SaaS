import { getXAuthContext } from "../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../lib/db/admin";
import { getPrimarySenderAccount } from "../../../lib/x/account-store";
import { resolveLeadByUsername } from "../../../lib/leads/resolve";

export async function GET() {
  const auth = await getXAuthContext();
  if (!auth) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("leads")
    .select("id,username,x_user_id,display_name,status,failure_reason,created_at")
    .eq("user_id", auth.userId)
    .order("created_at", { ascending: false });

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ leads: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await getXAuthContext();
  if (!auth) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as { username?: string; displayName?: string };
  const username = body.username?.replace(/^@/, "").trim();

  if (!username) {
    return Response.json({ error: "username_required" }, { status: 400 });
  }

  const sender = await getPrimarySenderAccount(auth.userId);
  if (!sender) {
    return Response.json({ error: "no_sender_account" }, { status: 400 });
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
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ lead: data }, { status: 201 });
}
