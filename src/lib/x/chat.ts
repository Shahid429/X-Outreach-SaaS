import { base64ToBytes, ChatXdkError, createChat, type PublicKeyRecord, type ServerChat } from "@xdevplatform/chat-xdk-server";
import { createLogger } from "../logging/logger";
import { xApiFetch } from "./client";
import { toXSendError, XSendError } from "./errors";

const log = createLogger("x/chat");

const API = "https://api.x.com/2";

/**
 * Encrypted X Chat, using X's "connected app" model: we sign and encrypt with
 * one key pair that belongs to the app owner. Users' own keys and PINs are
 * never requested, received or stored.
 */
export type XChatConfig = {
  appId: string;
  ownerUserId: string;
  ownerKeyVersion: string;
  ownerPrivateKeys: string;
};

/** Null when X Chat isn't set up, in which case only legacy DMs are used. */
export function getXChatConfig(): XChatConfig | null {
  const env = {
    X_CHAT_APP_ID: process.env.X_CHAT_APP_ID,
    X_CHAT_OWNER_USER_ID: process.env.X_CHAT_OWNER_USER_ID,
    X_CHAT_OWNER_KEY_VERSION: process.env.X_CHAT_OWNER_KEY_VERSION,
    X_CHAT_OWNER_PRIVATE_KEYS: process.env.X_CHAT_OWNER_PRIVATE_KEYS,
  };
  const missing = Object.entries(env).filter(([, value]) => !value).map(([name]) => name);

  if (missing.length > 0) {
    if (missing.length < Object.keys(env).length) {
      log.error("X Chat is off because its setup is incomplete", { missing });
    }
    return null;
  }

  return {
    appId: env.X_CHAT_APP_ID!,
    ownerUserId: env.X_CHAT_OWNER_USER_ID!,
    ownerKeyVersion: env.X_CHAT_OWNER_KEY_VERSION!,
    ownerPrivateKeys: env.X_CHAT_OWNER_PRIVATE_KEYS!,
  };
}

/** X only lists us as a connected app for accounts that granted dm.read and dm.write. */
export function hasChatScopes(scopes: string[] | null | undefined): boolean {
  return Boolean(scopes?.includes("dm.read") && scopes.includes("dm.write"));
}

async function chatRequest(path: string, accessToken: string, body?: unknown): Promise<Response> {
  const response = await xApiFetch(`${API}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  if (!response.ok) {
    const text = await response.text();
    log.warn("X rejected a Chat request", { path, status: response.status, body: text });
    throw toXSendError(response.status, text, response.headers);
  }
  return response;
}

/** GET a list, treating "not found" as empty. */
async function fetchList<T>(path: string, accessToken: string): Promise<T[]> {
  try {
    const { data } = (await (await chatRequest(path, accessToken)).json()) as { data?: T | T[] };
    return data === undefined || data === null ? [] : Array.isArray(data) ? data : [data];
  } catch (err) {
    if (err instanceof XSendError && err.status === 404) return [];
    throw err;
  }
}

async function openSession(config: XChatConfig, senderId: string, accessToken: string): Promise<ServerChat> {
  const chat = await createChat({
    resolvePublicKeys: async (userIds) =>
      Object.fromEntries(
        await Promise.all(
          userIds.map(async (id) => [id, await fetchList<PublicKeyRecord>(`/users/${id}/public_keys`, accessToken)] as const),
        ),
      ),
    resolveConversationKeys: (conversationId, versions) =>
      fetchList(
        `/chat/conversations/${conversationId}/keys${versions.length > 0 ? `?key_versions=${versions.join(",")}` : ""}`,
        accessToken,
      ),
  });

  try {
    const keys = base64ToBytes(config.ownerPrivateKeys);
    if (!keys) throw new Error("X_CHAT_OWNER_PRIVATE_KEYS is not valid base64");
    chat.importKeys({ keys, signingKeyVersion: config.ownerKeyVersion });
    chat.setIdentity({
      userId: config.ownerUserId,
      signingKeyVersion: config.ownerKeyVersion,
      // The app owner's account signs for itself; X rejects it as its own connected app.
      clientAppId: senderId === config.ownerUserId ? null : config.appId,
    });
  } catch (err) {
    chat.free();
    log.error("Couldn't load the X Chat keys", { error: err instanceof Error ? err.message : "unknown" });
    throw new XSendError("app_problem", "The X Chat keys on the server couldn't be loaded. Run the X Chat setup again, then resume.");
  }
  return chat;
}

function listsApp(records: PublicKeyRecord[], appId: string): boolean {
  return records.some((record) =>
    ((record.connected_apps ?? record.connectedApps ?? []) as Array<Record<string, unknown>>).some(
      (app) => String(app.client_app_id ?? app.clientAppId) === appId,
    ),
  );
}

/** Sends one encrypted message. Throws XSendError for anything X or the sender's setup refuses. */
export async function sendChatMessage(params: {
  config: XChatConfig;
  senderId: string;
  recipientId: string;
  text: string;
  accessToken: string;
}) {
  const { config, senderId, recipientId, text, accessToken } = params;
  const conversationId = `${recipientId}:${senderId}`;

  // One session per send: keys are always current, and one user's
  // conversation keys never sit in memory alongside another's.
  const [senderKeys, recipientKeys] = await Promise.all(
    [senderId, recipientId].map((id) => fetchList<PublicKeyRecord>(`/users/${id}/public_keys`, accessToken)),
  );
  if (senderKeys.length === 0) {
    throw new XSendError("sender_no_chat", "This account hasn't set up X Chat. Open Chat in the X app with it and create a passcode, then resume.");
  }
  if (recipientKeys.length === 0) {
    throw new XSendError("recipient_no_chat", "This person hasn't set up X Chat.");
  }
  if (senderId !== config.ownerUserId && !listsApp(senderKeys, config.appId)) {
    throw new XSendError("missing_scopes", "X doesn't list this app on the sending account yet. Reconnect the account, then resume.");
  }

  const chat = await openSession(config, senderId, accessToken);

  const postKeyChange = (change: { restConversationId: string; requestBody: Record<string, unknown> }) =>
    chatRequest(`/chat/conversations/${change.restConversationId}/keys`, accessToken, change.requestBody);

  const encrypt = () => chat.encryptMessageAsync({ conversationId, text, senderId });

  const post = async () => {
    const message = await encrypt();
    const response = await chatRequest(
      `/chat/conversations/${message.restConversationId}/messages`,
      accessToken,
      message.requestBody,
    );
    const { data } = (await response.json()) as { data?: { id?: string } };
    return { eventId: data?.id ?? message.messageId, conversationId: message.restConversationId };
  };

  try {
    chat.addPublicKeys({ [senderId]: senderKeys, [recipientId]: recipientKeys });

    try {
      await encrypt();
    } catch (err) {
      // No conversation yet, or one started before this app was connected and
      // so locked to us. Either way a new key is needed, once per conversation.
      if (!(err instanceof ChatXdkError) || err.kind === "invalidInput") throw err;
      const change = await chat.prepareConversationKeyChangeAsync({ conversationId, senderId });
      await postKeyChange(change);
    }

    try {
      return await post();
    } catch (err) {
      const problem =
        err instanceof XSendError && err.kind === "chat_key_stale"
          ? "conversationKeyOutOfDate"
          : err instanceof XSendError && err.kind === "chat_participant_changed"
            ? "recipientKeyChanged"
            : null;
      if (!problem) throw err;

      // X refused the message before delivering it, so one more try is safe.
      const recovery = await chat.recoverSendAsync({ conversationId, problem, senderId });
      if (recovery.keyChange) await postKeyChange(recovery.keyChange);
      return await post();
    }
  } finally {
    chat.free();
  }
}
