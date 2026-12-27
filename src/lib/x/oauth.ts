import crypto from "node:crypto";
import { xApiFetch } from "./client";

type XOAuthConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

export function getXOAuthConfig(): XOAuthConfig | null {
  const clientId = process.env.X_CLIENT_ID ?? process.env.NEXT_PUBLIC_X_CLIENT_ID;
  const clientSecret = process.env.X_CLIENT_SECRET;
  const redirectUri = process.env.X_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    return null;
  }

  return {
    clientId,
    clientSecret,
    redirectUri,
  };
}

export function generateState() {
  return crypto.randomBytes(32).toString("hex");
}

export function generatePkceVerifier() {
  return crypto.randomBytes(32).toString("base64url");
}

export function createPkceChallenge(verifier: string) {
  return crypto.createHash("sha256").update(verifier).digest("base64url");
}

export function buildXAuthorizeUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}) {
  const url = new URL("https://x.com/i/oauth2/authorize");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  // dm.read is required by X Chat: without it X never shares conversation keys
  // with the app. HypeCraft Labs doesn't read or store incoming messages.
  url.searchParams.set("scope", "users.read tweet.read dm.read dm.write offline.access");
  url.searchParams.set("state", params.state);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

export async function exchangeCodeForToken(params: {
  code: string;
  codeVerifier: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}) {
  const credentials = Buffer.from(`${params.clientId}:${params.clientSecret}`).toString("base64");

  const body = new URLSearchParams({
    code: params.code,
    grant_type: "authorization_code",
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    code_verifier: params.codeVerifier,
  });

  // Intentionally uses plain fetch (not xApiFetch) - the authorization code is
  // single-use, so blindly retrying on a 5xx risks double-consuming it if the
  // first attempt actually succeeded server-side before the response was lost.
  const response = await fetch("https://api.x.com/2/oauth2/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${credentials}`,
    },
    body,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`X token exchange failed: ${response.status} ${errorText}`);
  }

  const tokenData = (await response.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    token_type: string;
    scope?: string;
  };

  if (!tokenData.access_token) {
    throw new Error("X token exchange response missing access_token.");
  }

  return tokenData;
}

export async function refreshAccessToken(params: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}) {
  const credentials = Buffer.from(`${params.clientId}:${params.clientSecret}`).toString("base64");

  const body = new URLSearchParams({
    refresh_token: params.refreshToken,
    grant_type: "refresh_token",
    client_id: params.clientId,
  });

  // Unlike an authorization code, a refresh token is not single-use, so retrying
  // on a transient failure here (via xApiFetch) is safe.
  const response = await xApiFetch("https://api.x.com/2/oauth2/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${credentials}`,
    },
    body,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`X token refresh failed: ${response.status} ${errorText}`);
  }

  const tokenData = (await response.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    token_type: string;
    scope?: string;
  };

  if (!tokenData.access_token) {
    throw new Error("X token refresh response missing access_token.");
  }

  return tokenData;
}

export async function getXMe(accessToken: string) {
  const url = new URL("https://api.x.com/2/users/me");
  url.searchParams.set("user.fields", "profile_image_url,username,name");

  const response = await xApiFetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`X user lookup failed: ${response.status} ${errorText}`);
  }

  const payload = (await response.json()) as {
    data?: {
      id: string;
      username: string;
      name?: string;
      profile_image_url?: string;
    };
  };

  if (!payload.data?.id || !payload.data.username) {
    throw new Error("X user lookup response missing required fields.");
  }

  return payload.data;
}
