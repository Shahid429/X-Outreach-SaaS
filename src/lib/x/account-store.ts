import { decryptToken, encryptToken } from "../security/token-crypto";
import { getAdminClient } from "../db/admin";

type UpsertXAccountInput = {
  xUserId: string;
  username: string;
  displayName?: string;
  profileImage?: string;
  accessToken: string;
  refreshToken?: string;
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

    if (error || !data) {
      throw new Error(`Unable to find existing user: ${error?.message ?? "unknown"}`);
    }
    userData = data;
  } else {
    // Otherwise, try to find an existing user with THIS specific X account
    let user = await admin
      .from("users")
      .select("id")
      .eq("x_user_id", input.xUserId)
      .maybeSingle();

    // If no existing user with this x_user_id, create a new one
    if (user.error && user.error.code === "PGRST116") {
      // No user found, create a new one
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
        throw new Error(`Unable to create user: ${createError?.message ?? "unknown"}`);
      }
      userData = newUser;
    } else if (user.error) {
      throw new Error(`Unable to query user: ${user.error.message}`);
    } else {
      userData = user.data;
    }
  }

  if (!userData) {
    throw new Error("Unable to get or create user");
  }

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
      token_expires_at: null,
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

export async function getPrimarySenderAccount(userId: string) {
  const admin = getAdminClient();
  const { data, error } = await admin
    .from("x_accounts")
    .select("id,x_user_id,username,access_token_enc,refresh_token_enc")
    .eq("user_id", userId)
    .eq("is_active", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return {
    id: data.id,
    xUserId: data.x_user_id,
    username: data.username,
    accessToken: decryptToken(data.access_token_enc),
    refreshToken: data.refresh_token_enc ? decryptToken(data.refresh_token_enc) : undefined,
  };
}
