import { after } from "next/server";
import { getXAuthContext } from "../../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../../lib/db/admin";
import { processCampaignJobs } from "../../../../../lib/campaign/processor";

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

  // Reset any stuck "processing" jobs back to "pending" so they get re-picked
  await admin
    .from("jobs")
    .update({ status: "pending", updated_at: new Date().toISOString() })
    .eq("campaign_id", id)
    .eq("user_id", auth.userId)
    .eq("status", "processing");

  const { error } = await admin
    .from("campaigns")
    .update({ status: "running", updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", auth.userId);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  // Re-trigger background processing after response is sent
  after(() => processCampaignJobs(id, auth.userId));

  return Response.json({ status: "running" });
}
