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

  console.log("[upsertUserAndXAccount] Input:", {
    xUserId: input.xUserId,
    username: input.username,
    existingUserId: input.existingUserId,
  });

  // If we have an existing user ID (connecting another account), use that
  if (input.existingUserId) {
    console.log("[upsertUserAndXAccount] Looking for existing user:", input.existingUserId);
    const { data, error } = await admin
      .from("users")
      .select("id")
      .eq("id", input.existingUserId)
      .maybeSingle();

    if (error) {
      console.error("[upsertUserAndXAccount] Error querying existing user:", {
        error: error?.message,
        errorCode: error?.code,
      });
      throw new Error(`Unable to query existing user: ${error?.message ?? "unknown"}`);
    }

    if (data) {
      console.log("[upsertUserAndXAccount] Found existing user:", data);
      userData = data;
    } else {
      // User ID in session doesn't exist - probably database was reset
      // Fall through to find/create by x_user_id below
      console.log("[upsertUserAndXAccount] Existing user not found, falling back to x_user_id lookup");
    }
  }

  // If we don't have userData yet, find or create by x_user_id
  if (!userData) {
    // Otherwise, try to find an existing user with THIS specific X account
    console.log("[upsertUserAndXAccount] Looking for user by x_user_id:", input.xUserId);
    let user = await admin
      .from("users")
      .select("id")
      .eq("x_user_id", input.xUserId)
      .maybeSingle();

    console.log("[upsertUserAndXAccount] Query result:", {
      data: user.data,
      error: user.error?.message,
      errorCode: user.error?.code,
    });

    // If query error, throw it
    if (user.error) {
      console.error("[upsertUserAndXAccount] Query error:", {
        error: user.error.message,
        code: user.error.code,
      });
      throw new Error(`Unable to query user: ${user.error.message}`);
    }

    // If no existing user with this x_user_id, create a new one
    if (!user.data) {
      // No user found, create a new one
      console.log("[upsertUserAndXAccount] No user found, creating new user...");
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
        console.error("[upsertUserAndXAccount] Error creating user:", {
          error: createError?.message,
          errorCode: createError?.code,
        });
        throw new Error(`Unable to create user: ${createError?.message ?? "unknown"}`);
      }
      console.log("[upsertUserAndXAccount] Created new user:", newUser);
      userData = newUser;
    } else {
      console.log("[upsertUserAndXAccount] Found existing user:", user.data);
      userData = user.data;
    }
  }

  if (!userData || !userData.id) {
    throw new Error("Unable to get or create user - userData is missing");
  }

  console.log("[upsertUserAndXAccount] Upserting X account for user:", userData.id);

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
