// Site-wide password gate, independent of X OAuth (see session.ts) -- this
// protects the app from being reachable at all before a shared password is
// entered, rather than authenticating a specific user.
//
// Uses the Web Crypto API (globalThis.crypto.subtle) rather than node:crypto
// so this module works unmodified in both the default Edge middleware runtime
// and ordinary Node API routes -- node:crypto is not available in the Edge
// runtime, and Node's own alternative (opting middleware into the Node.js
// runtime) requires an experimental flag this project doesn't otherwise need.
const GATE_COOKIE = "app_gate";
const GATE_MARKER = "blackwall-app-gate-v1";
const GATE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

export function getAppGateCookieName() {
  return GATE_COOKIE;
}

export function getAppGateMaxAgeSeconds() {
  return GATE_MAX_AGE_SECONDS;
}

export function getAppPassword() {
  const password = process.env.APP_PASSWORD;
  if (!password) {
    throw new Error(
      "APP_PASSWORD is not configured. Set it as an env var to enable the dashboard password gate.",
    );
  }
  return password;
}

function getGateSecret() {
  // Reuses APP_SESSION_SECRET (already a required secret for signing the
  // x_session cookie) -- this is a distinct cookie/payload namespace, so
  // sharing the signing key does not let one cookie be replayed as the other.
  const secret = process.env.APP_SESSION_SECRET;
  if (!secret) {
    throw new Error("APP_SESSION_SECRET is not configured.");
  }
  return secret;
}

function toBase64Url(bytes: ArrayBuffer): string {
  const binary = String.fromCharCode(...new Uint8Array(bytes));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const withPadding = padded + "=".repeat((4 - (padded.length % 4)) % 4);
  const binary = atob(withPadding);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

async function importHmacKey(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

/** Constant-time string comparison (no native equivalent in the Edge runtime). */
function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

/** Checks a submitted password against APP_PASSWORD using a constant-time comparison. */
export function verifyAppPassword(submitted: string): boolean {
  return timingSafeEqualStr(getAppPassword(), submitted);
}

/** Value to store in the app_gate cookie once the password has been verified. */
export async function signGateCookieValue(): Promise<string> {
  const key = await importHmacKey(getGateSecret());
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(GATE_MARKER));
  return `${GATE_MARKER}.${toBase64Url(signature)}`;
}

/** Verifies a cookie value produced by signGateCookieValue(). */
export async function verifyGateCookieValue(value: string | undefined | null): Promise<boolean> {
  if (!value) {
    return false;
  }

  const [marker, signature] = value.split(".");
  if (marker !== GATE_MARKER || !signature) {
    return false;
  }

  let secret: string;
  try {
    secret = getGateSecret();
  } catch {
    return false;
  }

  try {
    const key = await importHmacKey(secret);
    return await crypto.subtle.verify(
      "HMAC",
      key,
      fromBase64Url(signature) as BufferSource,
      new TextEncoder().encode(marker),
    );
  } catch {
    return false;
  }
}
