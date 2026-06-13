import { getXAuthContext } from "../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../lib/db/admin";

export async function GET() {
  try {
    const auth = await getXAuthContext();
    if (!auth) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    const admin = getAdminClient();
    const { data, error } = await admin
      .from("campaigns")
      .select("*")
      .eq("user_id", auth.userId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("[GET /api/campaigns] Query error:", error);
      return Response.json({ error: error.message }, { status: 500 });
    }

    return Response.json({ campaigns: data ?? [] });
  } catch (err) {
    console.error("[GET /api/campaigns] Exception:", err);
    const message = err instanceof Error ? err.message : "Internal server error";
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getXAuthContext();
    if (!auth) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as {
      name?: string;
      campaignType?: string;
      messageTemplate?: string;
      senderAccountId?: string | null;
      scheduleAt?: string | null;
    };

    if (!body.name?.trim()) {
      return Response.json({ error: "name is required" }, { status: 400 });
    }

    const campaignType = (body.campaignType || "template") as "template" | "custom_message";
    if (!["template", "custom_message"].includes(campaignType)) {
      return Response.json({ error: "invalid campaignType" }, { status: 400 });
    }

    const admin = getAdminClient();
    const { data, error } = await admin
      .from("campaigns")
      .insert({
        user_id: auth.userId,
        name: body.name.trim(),
        campaign_type: campaignType,
        message_template: campaignType === "template" ? (body.messageTemplate?.trim() || "") : "",
        status: "draft",
        sender_account_id: body.senderAccountId ?? null,
        schedule_at: body.scheduleAt ?? null,
      })
      .select("id,name,campaign_type,status,sender_account_id,schedule_at,created_at")
      .single();

    if (error) {
      console.error("[POST /api/campaigns] Query error:", error);
      return Response.json({ error: error.message }, { status: 500 });
    }

    return Response.json({ campaign: data }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/campaigns] Exception:", err);
    const message = err instanceof Error ? err.message : "Internal server error";
    return Response.json({ error: message }, { status: 500 });
  }
}

