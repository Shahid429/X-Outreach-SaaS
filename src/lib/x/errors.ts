/**
 * Turns an X API error response into something the app can act on.
 *
 * `scope: "recipient"` failures concern one lead; the campaign carries on.
 * `scope: "sender"` failures would hit every remaining lead the same way, so
 * the campaign stops instead of burning through its list (and API credits).
 */
export type XSendErrorKind =
  | "recipient_refused"
  /** A legacy DM was refused because the conversation is encrypted. */
  | "chat_required"
  | "recipient_no_chat"
  | "chat_key_stale"
  | "chat_participant_changed"
  | "sender_no_chat"
  | "app_problem"
  | "unauthorized"
  | "missing_scopes"
  | "credits_depleted"
  | "rate_limited"
  | "unknown";

const SENDER_KINDS = new Set<XSendErrorKind>([
  "unauthorized",
  "missing_scopes",
  "credits_depleted",
  "rate_limited",
  "sender_no_chat",
  "app_problem",
]);

export class XSendError extends Error {
  constructor(
    readonly kind: XSendErrorKind,
    /** Safe to show to the user. */
    message: string,
    /** Only for rate_limited: when sending may continue. */
    readonly retryAt: Date | null = null,
    /** HTTP status, when the error came from an X response. */
    readonly status: number | null = null,
  ) {
    super(message);
    this.name = "XSendError";
  }

  get scope(): "recipient" | "sender" {
    return SENDER_KINDS.has(this.kind) ? "sender" : "recipient";
  }
}

const DEFAULT_WINDOW_MS = 15 * 60 * 1000;

function rateLimitRetryAt(headers: Headers, now: number): Date {
  const retryAfter = Number(headers.get("retry-after"));
  if (retryAfter > 0) return new Date(now + retryAfter * 1000);

  const reset = Number(headers.get("x-rate-limit-reset")) * 1000;
  if (reset > now) return new Date(reset);

  return new Date(now + DEFAULT_WINDOW_MS);
}

export function toXSendError(status: number, body: string, headers: Headers, now = Date.now()): XSendError {
  let type = "";
  let missingScopes: string[] = [];
  try {
    const parsed = JSON.parse(body) as { type?: unknown; missing_scopes?: unknown };
    if (typeof parsed.type === "string") type = parsed.type;
    if (Array.isArray(parsed.missing_scopes)) missingScopes = parsed.missing_scopes.map(String);
  } catch {
    // Not every error body is JSON; the status code still tells us enough.
  }

  const error = (kind: XSendErrorKind, message: string, retryAt: Date | null = null) =>
    new XSendError(kind, message, retryAt, status);

  // Spend caps can arrive as a 429, but waiting out a rate limit won't lift them.
  if (status === 402 || /credits-depleted|spend-cap|usage-capped/.test(type)) {
    return error("credits_depleted", "Your X API credits or spending limit have run out. Check console.x.com, then resume.");
  }
  if (status === 429) {
    return error("rate_limited", "X's sending limit was reached.", rateLimitRetryAt(headers, now));
  }
  if (status === 401) {
    return error("unauthorized", "X rejected this account's sign-in. Reconnect the account, then resume.");
  }
  if (status === 403 && (missingScopes.length > 0 || /unsupported-authentication|missing-scopes/.test(type))) {
    return error("missing_scopes", "This account hasn't granted permission to send messages. Reconnect it, then resume.");
  }
  if (type.includes("client-forbidden")) {
    return error("app_problem", "X hasn't given this app access to messaging. Check the app at console.x.com, then resume.");
  }
  if (/encryption-required|unencrypted-send-not-allowed/.test(type)) {
    return error("chat_required", "This conversation uses encrypted X Chat, which isn't set up in HypeCraft Labs yet.");
  }
  // Checked before "xchat-setup-required", which it contains.
  if (type.includes("recipient-xchat-setup-required")) {
    return error("recipient_no_chat", "This person hasn't set up X Chat.");
  }
  if (type.includes("xchat-setup-required")) {
    return error("sender_no_chat", "This account hasn't set up X Chat. Open Chat in the X app with it and create a passcode, then resume.");
  }
  if (type.includes("conversation-key-out-of-date")) {
    return error("chat_key_stale", "The encryption key for this conversation changed while sending. Try again.");
  }
  if (/recipient-key-changed|connected-app-keys-required/.test(type)) {
    return error("chat_participant_changed", "This person's encryption keys changed while sending. Try again.");
  }
  if (type.includes("message-request-not-supported")) {
    return error("recipient_refused", "X only allows encrypted messages to people who follow this account or have chatted with it.");
  }
  if (status === 403) {
    return error("recipient_refused", "This person doesn't accept messages from this account.");
  }
  return error("unknown", `X couldn't deliver this message (error ${status}).`);
}
