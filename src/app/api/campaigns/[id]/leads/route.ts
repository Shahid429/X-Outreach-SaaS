import { getXAuthContext } from "../../../../../lib/auth/x-auth-context";
import { getCampaignLeadsWithStatus } from "../../../../../lib/campaign/queries";
import { apiError, UNAUTHORIZED } from "../../../../../lib/http/api-error";
import { createLogger } from "../../../../../lib/logging/logger";

const log = createLogger("api/campaigns/:id/leads");

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const { id } = await params;

  try {
    const leads = await getCampaignLeadsWithStatus(id, auth.userId);
    if (leads === null) {
      return apiError("Campaign not found", 404, "not_found");
    }

    return Response.json({ leads });
  } catch (err) {
    log.error("GET exception", { campaignId: id, err });
    return apiError("Internal server error", 500);
  }
}
