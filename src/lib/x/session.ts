import crypto from "node:crypto";

const X_SESSION_COOKIE = "x_session";

export type XSession = {
  id: string; // X user ID
  userId?: string; // Internal app user ID (for multi-account support)
  username: string;
  name?: string;
  profileImageUrl?: string;
  createdAt: number;
};

type SessionEnvelope = {
  payload: XSession;
  signature: string;
};

function getSessionSecret() {
  // Required explicitly - no fallback to other secrets (see token-crypto.ts for why:
  // session-signing and token-encryption are distinct concerns and must not share
  // key material).
  return process.env.APP_SESSION_SECRET ?? "";
}

function signPayload(payloadBase64: string, secret: string) {
  return crypto.createHmac("sha256", secret).update(payloadBase64).digest("base64url");
}

export function getXSessionCookieName() {
  return X_SESSION_COOKIE;
}

export function encodeXSession(session: Omit<XSession, "createdAt">) {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error("Session secret is not configured.");
  }

  const payload: XSession = {
    ...session,
    createdAt: Date.now(),
  };

  const payloadBase64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = signPayload(payloadBase64, secret);

  const envelope: SessionEnvelope = {
    payload,
    signature,
  };

  return Buffer.from(JSON.stringify(envelope), "utf8").toString("base64url");
}

export function decodeXSession(value: string | undefined) {
  if (!value) {
    return null;
  }

  const secret = getSessionSecret();
  if (!secret) {
    return null;
  }

  try {
    const decoded = Buffer.from(value, "base64url").toString("utf8");
    const envelope = JSON.parse(decoded) as SessionEnvelope;

    if (!envelope.payload || !envelope.signature) {
      return null;
    }

    const payloadBase64 = Buffer.from(JSON.stringify(envelope.payload), "utf8").toString(
      "base64url",
    );

    const expected = signPayload(payloadBase64, secret);
    if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(envelope.signature))) {
      return null;
    }

    return envelope.payload;
  } catch {
    return null;
  }
}
