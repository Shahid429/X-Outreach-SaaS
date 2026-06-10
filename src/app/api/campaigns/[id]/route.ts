import { getXAuthContext } from "../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../lib/db/admin";

type RouteParams = {
  params: Promise<{ id: string }>;
};

export async function GET(_: Request, { params }: RouteParams) {
  const auth = await getXAuthContext();
  if (!auth) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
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
    return Response.json({ error: error.message }, { status: 500 });
  }
  if (!data) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  return Response.json({ campaign: data });
}

export async function PATCH(request: Request, { params }: RouteParams) {
  const auth = await getXAuthContext();
  if (!auth) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const body = (await request.json()) as {
    name?: string;
    messageTemplate?: string;
    status?: string;
    senderAccountId?: string | null;
    scheduleAt?: string | null;
  };

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (typeof body.name === "string") updates.name = body.name.trim();
  if (typeof body.messageTemplate === "string") updates.message_template = body.messageTemplate.trim();
  if (typeof body.status === "string") updates.status = body.status;
  if (body.senderAccountId !== undefined) updates.sender_account_id = body.senderAccountId;
  if (body.scheduleAt !== undefined) updates.schedule_at = body.scheduleAt;

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("campaigns")
    .update(updates)
    .eq("id", id)
    .eq("user_id", auth.userId)
    .select("*")
    .maybeSingle();

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
  if (!data) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  return Response.json({ campaign: data });
}

export async function DELETE(_: Request, { params }: RouteParams) {
  const auth = await getXAuthContext();
  if (!auth) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const admin = getAdminClient();
  const { error } = await admin.from("campaigns").delete().eq("id", id).eq("user_id", auth.userId);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ ok: true });
}
