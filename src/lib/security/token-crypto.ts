import crypto from "node:crypto";

function getKey() {
  // Required explicitly - no fallback to other secrets. Token-at-rest encryption
  // and session signing (see session.ts) are logically distinct security purposes;
  // deriving both from the same underlying secret would mean compromising one
  // compromises the other.
  const secret = process.env.TOKEN_ENCRYPTION_KEY;

  if (!secret) {
    throw new Error(
      "TOKEN_ENCRYPTION_KEY is not configured. Generate one with `openssl rand -hex 32` and set it as an env var.",
    );
  }

  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptToken(plaintext: string) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptToken(payload: string) {
  const [ivBase64, tagBase64, dataBase64] = payload.split(".");
  if (!ivBase64 || !tagBase64 || !dataBase64) {
    throw new Error("Invalid encrypted token format.");
  }

  const iv = Buffer.from(ivBase64, "base64url");
  const tag = Buffer.from(tagBase64, "base64url");
  const encrypted = Buffer.from(dataBase64, "base64url");
  const decipher = crypto.createDecipheriv("aes-256-gcm", getKey(), iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}
