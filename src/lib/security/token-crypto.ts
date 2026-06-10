import crypto from "node:crypto";

function getKey() {
  const secret =
    process.env.TOKEN_ENCRYPTION_KEY ??
    process.env.APP_SESSION_SECRET ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    process.env.X_CLIENT_SECRET;

  if (!secret) {
    throw new Error("Token encryption key is not configured.");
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
