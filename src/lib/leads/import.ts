import { getAdminClient } from "../db/admin";
import { apiError } from "../http/api-error";
import { createLogger } from "../logging/logger";
import { getSenderAccount } from "../x/account-store";
import { getXChatConfig, hasChatScopes } from "../x/chat";
import type { resolveLeadByUsername } from "./resolve";

const log = createLogger("leads/import");

/**
 * Picks the account to look leads up with. Whether someone can be messaged
 * depends on who is asking, so it has to be the campaign's own sender.
 */
export async function getImportSender(userId: string, campaignId?: string) {
  let accountId: string | null = null;

  if (campaignId) {
    const { data: campaign, error } = await getAdminClient()
      .from("campaigns")
      .select("sender_account_id")
      .eq("id", campaignId)
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      log.error("Campaign fetch error", { campaignId, error: error.message });
      return { ok: false as const, response: apiError("Failed to load campaign", 500, "db_error") };
    }
    if (!campaign) {
      return { ok: false as const, response: apiError("Campaign not found", 404, "not_found") };
    }
    accountId = campaign.sender_account_id;
  }

  const sender = await getSenderAccount(userId, accountId);
  if (!sender) {
    const message = accountId
      ? "This campaign's X account is disconnected. Reconnect it first."
      : "No X account connected. Connect one first.";
    return { ok: false as const, response: apiError(message, 400, "no_sender_account") };
  }

  return { ok: true as const, sender, includeChat: getXChatConfig() !== null && hasChatScopes(sender.scopes) };
}

/** The lead columns that record what X said about a username. */
export function resolutionFields(
  resolution: Awaited<ReturnType<typeof resolveLeadByUsername>>,
  includeChat: boolean,
): Record<string, unknown> {
  if (!resolution.ok) {
    return { status: "failed", failure_reason: resolution.error };
  }

  const { xUserId, displayName, receivesYourDm, chatType } = resolution.data;
  const reachable = receivesYourDm || chatType === "encrypted";
  return {
    x_user_id: xUserId,
    display_name: displayName,
    status: reachable ? "resolved" : "failed",
    failure_reason: reachable ? null : "This person doesn't accept messages from this account.",
    ...(includeChat ? { chat_type: chatType } : {}),
  };
}
