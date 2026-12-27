// One-time setup for encrypted X Chat: unlocks the app owner's own X Chat keys
// with their passcode and saves them to .env.local for the server to use.
//
//   npm run setup:x-chat -- <app owner's X username>
//
// Run it yourself in a terminal. The passcode is typed at a hidden prompt and
// is neither printed nor stored; it goes only to X's key-storage service
// (Juicebox), which returns the keys. X locks the keys after too many wrong
// passcodes, so this script makes one attempt per run.
import crypto from "node:crypto";
import { appendFile, readFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { bytesToBase64, createChat } from "@xdevplatform/chat-xdk-server";
import { createClient } from "@supabase/supabase-js";

const ENV_FILE = ".env.local";
const API = "https://api.x.com/2";

class SetupError extends Error {}

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new SetupError(`${name} is missing from ${ENV_FILE}.`);
  return value;
}

/** Mirrors decryptToken in src/lib/security/token-crypto.ts. */
function decryptToken(payload) {
  const [iv, tag, data] = payload.split(".").map((part) => Buffer.from(part, "base64url"));
  const key = crypto.createHash("sha256").update(requireEnv("TOKEN_ENCRYPTION_KEY")).digest();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

async function ask(question, { hidden = false } = {}) {
  let muted = false;
  const output = new Writable({
    write(chunk, _encoding, done) {
      if (!muted) process.stdout.write(chunk);
      done();
    },
  });
  const prompt = createInterface({ input: process.stdin, output, terminal: true });
  const answer = prompt.question(question);
  muted = hidden;
  try {
    return (await answer).trim();
  } finally {
    prompt.close();
    if (hidden) process.stdout.write("\n");
  }
}

async function loadOwner(username) {
  const db = createClient(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"));
  const { data: rows, error } = await db
    .from("x_accounts")
    .select("x_user_id,username,scopes,access_token_enc,token_expires_at")
    .eq("username", username)
    .eq("is_active", true)
    .order("updated_at", { ascending: false })
    .limit(1);

  if (error) throw new SetupError(`Couldn't read your connected accounts: ${error.message}`);
  const account = rows[0];
  if (!account) {
    throw new SetupError(`@${username} isn't connected. Connect it on the X accounts page (check the capitalisation too), then run this again.`);
  }
  const expired = account.token_expires_at && new Date(account.token_expires_at) <= new Date();
  if (!account.scopes?.includes("dm.read") || expired) {
    throw new SetupError(`Reconnect @${username} on the X accounts page, then run this again within two hours.`);
  }
  return { userId: account.x_user_id, accessToken: decryptToken(account.access_token_enc) };
}

async function loadLatestKey(userId, accessToken) {
  const response = await fetch(`${API}/users/${userId}/public_keys`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok && response.status !== 404) {
    throw new SetupError(`X refused to return this account's keys (error ${response.status}): ${await response.text()}`);
  }
  const data = response.ok ? (await response.json()).data : null;
  const latest = [data ?? []]
    .flat()
    .sort((a, b) => Number(b.public_key_version) - Number(a.public_key_version))[0];
  if (!latest?.juicebox_config) {
    throw new SetupError("This account hasn't set up X Chat. Open Chat in the X app with it, create a passcode, then run this again.");
  }
  return latest;
}

async function unlock(latest, passcode) {
  const tokens = new Map(
    (latest.juicebox_config.token_map ?? []).map(({ key, value }) => [String(key).toLowerCase(), value?.token]),
  );
  const chat = await createChat({
    juiceboxConfig: JSON.stringify(latest.juicebox_config),
    getAuthToken: async (realm) => tokens.get(realm.toLowerCase()) ?? "",
  });
  try {
    await chat.unlock(passcode);
    // X lists the key with a fixed header in front; the SDK returns it bare.
    const unlocked = Buffer.from(chat.getPublicKeys().identity, "base64");
    const listed = Buffer.from(latest.public_key, "base64").subarray(-unlocked.length);
    if (!unlocked.equals(listed)) {
      throw new SetupError("The unlocked keys don't match the ones X lists for this account. Nothing was saved.");
    }
    const keys = chat.exportKeys();
    const encoded = bytesToBase64(keys);
    keys.fill(0);
    return encoded;
  } catch (err) {
    if (err.kind === "invalidPin") {
      const left = err.guessesRemaining;
      throw new SetupError(`Wrong passcode.${left === null ? "" : ` ${left} attempts left before X locks these keys.`}`);
    }
    throw err;
  } finally {
    chat.free();
  }
}

async function main() {
  const username = process.argv[2]?.replace(/^@/, "");
  if (!username) throw new SetupError("Usage: npm run setup:x-chat -- <app owner's X username>");

  const envFile = await readFile(ENV_FILE, "utf8");
  if (/^X_CHAT_\w+=\S/m.test(envFile)) {
    throw new SetupError(`${ENV_FILE} already has X_CHAT_ values. Remove them first if you want to set this up again.`);
  }

  const { userId, accessToken } = await loadOwner(username);
  const latest = await loadLatestKey(userId, accessToken);

  const appId = await ask("App ID (the number shown for your app at console.x.com): ");
  if (!/^\d+$/.test(appId)) throw new SetupError("The app ID is digits only. It isn't the OAuth client ID.");
  const passcode = await ask(`X Chat passcode for @${username} (hidden): `, { hidden: true });
  if (!passcode) throw new SetupError("No passcode entered.");

  const privateKeys = await unlock(latest, passcode);
  await appendFile(
    ENV_FILE,
    [
      envFile.endsWith("\n") ? "" : "\n",
      `X_CHAT_APP_ID=${appId}\n`,
      `X_CHAT_OWNER_USER_ID=${userId}\n`,
      `X_CHAT_OWNER_KEY_VERSION=${latest.public_key_version}\n`,
      `X_CHAT_OWNER_PRIVATE_KEYS=${privateKeys}\n`,
    ].join(""),
  );
  console.log(`Saved. Copy the four X_CHAT_ values from ${ENV_FILE} to your hosting environment, and keep them private.`);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err instanceof SetupError ? err.message : err);
    process.exit(1);
  },
);
