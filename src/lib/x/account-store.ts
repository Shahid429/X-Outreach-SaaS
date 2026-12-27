import { decryptToken, encryptToken } from "../security/token-crypto";
import { getAdminClient } from "../db/admin";
import { getXOAuthConfig, refreshAccessToken } from "./oauth";
import { createLogger } from "../logging/logger";

const log = createLogger("account-store");

type UpsertXAccountInput = {
  xUserId: string;
  username: string;
  displayName?: string;
  profileImage?: string;
  accessToken: string;
  refreshToken?: string;
  expiresIn?: number;
  scope?: string;
  existingUserId?: string; // If provided, link this X account to existing user
};

export async function upsertUserAndXAccount(input: UpsertXAccountInput) {
  const admin = getAdminClient();
  const nowIso = new Date().toISOString();

  let userData;

  // If we have an existing user ID (connecting another account), use that
  if (input.existingUserId) {
    const { data, error } = await admin
      .from("users")
      .select("id")
      .eq("id", input.existingUserId)
      .maybeSingle();

    if (error) {
      log.error("Error querying existing user", { error: error.message, code: error.code });
      throw new Error(`Unable to query existing user: ${error?.message ?? "unknown"}`);
    }

    if (data) {
      userData = data;
    }
    // else: user ID in session doesn't exist (e.g. database was reset) -
    // fall through to find/create by x_user_id below
  }

  // If we don't have userData yet, find or create by x_user_id
  if (!userData) {
    const user = await admin
      .from("users")
      .select("id")
      .eq("x_user_id", input.xUserId)
      .maybeSingle();

    if (user.error) {
      log.error("Error querying user by x_user_id", { error: user.error.message, code: user.error.code });
      throw new Error(`Unable to query user: ${user.error.message}`);
    }

    if (!user.data) {
      const { data: newUser, error: createError } = await admin
        .from("users")
        .insert({
          x_user_id: input.xUserId,
          username: input.username,
          name: input.displayName ?? input.username,
          created_at: nowIso,
          updated_at: nowIso,
        })
        .select("id")
        .single();

      if (createError || !newUser) {
        log.error("Error creating user", { error: createError?.message, code: createError?.code });
        throw new Error(`Unable to create user: ${createError?.message ?? "unknown"}`);
      }
      log.info("Created new user", { userId: newUser.id, xUserId: input.xUserId });
      userData = newUser;
    } else {
      userData = user.data;
    }
  }

  if (!userData || !userData.id) {
    throw new Error("Unable to get or create user - userData is missing");
  }

  const tokenExpiresAt = input.expiresIn
    ? new Date(Date.now() + input.expiresIn * 1000).toISOString()
    : null;

  const { error: accountError } = await admin.from("x_accounts").upsert(
    {
      user_id: userData.id,
      x_user_id: input.xUserId,
      username: input.username,
      display_name: input.displayName ?? input.username,
      profile_image: input.profileImage ?? null,
      access_token_enc: encryptToken(input.accessToken),
      refresh_token_enc: input.refreshToken ? encryptToken(input.refreshToken) : null,
      scopes: input.scope ? input.scope.split(" ") : [],
      token_expires_at: tokenExpiresAt,
      is_active: true,
      updated_at: nowIso,
    },
    { onConflict: "user_id,x_user_id" },
  );

  if (accountError) {
    throw new Error(`Unable to upsert X account: ${accountError.message}`);
  }

  return userData.id;
}

type XAccountTokenRow = {
  id: string;
  access_token_enc: string;
  refresh_token_enc: string | null;
  token_expires_at: string | null;
};

// Refresh a bit before actual expiry so a slow request doesn't race the clock.
const REFRESH_MARGIN_MS = 60_000;

async function refreshAndPersist(row: XAccountTokenRow): Promise<string | null> {
  const admin = getAdminClient();
  const config = getXOAuthConfig();

  if (!row.refresh_token_enc || !config) {
    return null;
  }

  try {
    const refreshed = await refreshAccessToken({
      refreshToken: decryptToken(row.refresh_token_enc),
      clientId: config.clientId,
      clientSecret: config.clientSecret,
    });

    const nowIso = new Date().toISOString();
    const newExpiresAt = refreshed.expires_in
      ? new Date(Date.now() + refreshed.expires_in * 1000).toISOString()
      : null;

    await admin
      .from("x_accounts")
      .update({
        access_token_enc: encryptToken(refreshed.access_token),
        refresh_token_enc: refreshed.refresh_token
          ? encryptToken(refreshed.refresh_token)
          : row.refresh_token_enc,
        token_expires_at: newExpiresAt,
        updated_at: nowIso,
      })
      .eq("id", row.id);

    return refreshed.access_token;
  } catch (err) {
    log.error("Token refresh failed", {
      accountId: row.id,
      error: err instanceof Error ? err.message : err,
    });
    // The refresh token itself is most likely invalid/revoked at this point -
    // mark the account inactive so the UI can prompt the user to reconnect,
    // rather than silently retrying a doomed refresh on every future send.
    await admin
      .from("x_accounts")
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq("id", row.id);
    return null;
  }
}

/** Returns a valid (refreshed if necessary) access token, or null if the account can't produce one. */
async function getValidAccessTokenForRow(row: XAccountTokenRow): Promise<string | null> {
  const isExpiringSoon =
    row.token_expires_at !== null &&
    new Date(row.token_expires_at).getTime() - REFRESH_MARGIN_MS <= Date.now();

  if (!isExpiringSoon) {
    return decryptToken(row.access_token_enc);
  }

  const refreshed = await refreshAndPersist(row);
  return refreshed ?? decryptToken(row.access_token_enc);
}

/** Fetch a fresh access token unconditionally, bypassing the expiry check (used to recover from a 401). */
export async function forceRefreshAccessToken(accountId: string, userId: string): Promise<string | null> {
  const admin = getAdminClient();
  const { data, error } = await admin
    .from("x_accounts")
    .select("id,access_token_enc,refresh_token_enc,token_expires_at")
    .eq("id", accountId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return refreshAndPersist(data as XAccountTokenRow);
}

/** Returns a valid access token for a specific X account owned by userId, refreshing it if needed. */
export async function getValidAccessToken(accountId: string, userId: string): Promise<string | null> {
  const admin = getAdminClient();
  const { data, error } = await admin
    .from("x_accounts")
    .select("id,access_token_enc,refresh_token_enc,token_expires_at")
    .eq("id", accountId)
    .eq("user_id", userId)
    .eq("is_active", true)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return getValidAccessTokenForRow(data as XAccountTokenRow);
}

/** A connected account ready to call X with: the given one, or the user's first. */
export async function getSenderAccount(userId: string, accountId?: string | null) {
  const admin = getAdminClient();
  let query = admin
    .from("x_accounts")
    .select("id,x_user_id,username,scopes,access_token_enc,refresh_token_enc,token_expires_at")
    .eq("user_id", userId)
    .eq("is_active", true);
  if (accountId) query = query.eq("id", accountId);

  const { data, error } = await query
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const accessToken = await getValidAccessTokenForRow(data as XAccountTokenRow);
  if (!accessToken) {
    return null;
  }

  return {
    id: data.id,
    xUserId: data.x_user_id,
    username: data.username,
    scopes: (data.scopes ?? []) as string[],
    accessToken,
  };
}
