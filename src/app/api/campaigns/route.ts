import { getXAuthContext } from "../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../lib/db/admin";

export async function GET() {
  const auth = await getXAuthContext();
  if (!auth) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("campaigns")
    .select("id,name,message_template,status,sender_account_id,schedule_at,created_at,updated_at")
    .eq("user_id", auth.userId)
    .order("created_at", { ascending: false });

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ campaigns: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await getXAuthContext();
  if (!auth) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as {
    name?: string;
    messageTemplate?: string;
    senderAccountId?: string | null;
    scheduleAt?: string | null;
  };

  if (!body.name?.trim() || !body.messageTemplate?.trim()) {
    return Response.json({ error: "name and messageTemplate are required" }, { status: 400 });
  }

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("campaigns")
    .insert({
      user_id: auth.userId,
      name: body.name.trim(),
      message_template: body.messageTemplate.trim(),
      status: "draft",
      sender_account_id: body.senderAccountId ?? null,
      schedule_at: body.scheduleAt ?? null,
    })
    .select("id,name,message_template,status,sender_account_id,schedule_at,created_at")
    .single();

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ campaign: data }, { status: 201 });
}

