import { xApiFetch } from "../x/client";
import { createLogger } from "../logging/logger";

const log = createLogger("leads/resolve");

const LOOKUP_ERRORS: Record<number, string> = {
  402: "Your X API credits have run out. Add credits at console.x.com, then import again.",
  404: "This username wasn't found on X.",
  429: "X's lookup limit was reached. Import this lead again in 15 minutes.",
};

export type ResolvedLead = {
  xUserId: string;
  username: string;
  displayName: string;
  receivesYourDm: boolean;
  /** How X Chat reaches them; null when X wasn't asked. */
  chatType: "encrypted" | "unencrypted" | "none" | null;
};

/** Both "receives" answers are specific to the account behind `accessToken`. */
export async function resolveLeadByUsername(
  username: string,
  accessToken: string,
  { includeChat = false }: { includeChat?: boolean } = {},
) {
  const url = new URL(`https://api.x.com/2/users/by/username/${encodeURIComponent(username)}`);
  url.searchParams.set("user.fields", `receives_your_dm,name,username,profile_image_url${includeChat ? ",receives_your_chat" : ""}`);

  const response = await xApiFetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    log.warn("Username lookup failed", { status: response.status, body: await response.text() });
    return {
      ok: false as const,
      error: LOOKUP_ERRORS[response.status] ?? `X couldn't look up this username (error ${response.status}).`,
    };
  }

  const payload = (await response.json()) as {
    data?: {
      id?: string;
      username?: string;
      name?: string;
      receives_your_dm?: boolean;
      receives_your_chat?: ResolvedLead["chatType"];
    };
  };

  if (!payload.data?.id || !payload.data.username) {
    return {
      ok: false as const,
      error: "This username wasn't found on X.",
    };
  }

  return {
    ok: true as const,
    data: {
      xUserId: payload.data.id,
      username: payload.data.username,
      displayName: payload.data.name ?? payload.data.username,
      receivesYourDm: payload.data.receives_your_dm ?? true,
      chatType: payload.data.receives_your_chat ?? null,
    } satisfies ResolvedLead,
  };
}
