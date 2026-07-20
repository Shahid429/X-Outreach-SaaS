import { NextResponse, type NextRequest } from "next/server";
import { exchangeCodeForToken, getXMe, getXOAuthConfig } from "../../../../lib/x/oauth";
import { encodeXSession, getXSessionCookieName, decodeXSession } from "../../../../lib/x/session";
import { upsertUserAndXAccount } from "../../../../lib/x/account-store";
import { RATE_LIMITS, checkRateLimit, getClientIp } from "../../../../lib/security/rate-limit";
import { createLogger } from "../../../../lib/logging/logger";

const log = createLogger("api/x/callback");

const X_STATE_COOKIE = "x_oauth_state";
const X_VERIFIER_COOKIE = "x_oauth_verifier";
const X_REDIRECT_URI_COOKIE = "x_oauth_redirect_uri";

function clearPkceCookies(response: NextResponse) {
  response.cookies.set({
    name: X_STATE_COOKIE,
    value: "",
    maxAge: 0,
    path: "/",
  });
  response.cookies.set({
    name: X_VERIFIER_COOKIE,
    value: "",
    maxAge: 0,
    path: "/",
  });
  response.cookies.set({
    name: X_REDIRECT_URI_COOKIE,
    value: "",
    maxAge: 0,
    path: "/",
  });
}

function redirectWithError(request: NextRequest, error: string) {
  const url = new URL(`/login?error=${encodeURIComponent(error)}`, request.url);
  const response = NextResponse.redirect(url);
  clearPkceCookies(response);
  return response;
}

export async function GET(request: NextRequest) {
  const rateLimit = await checkRateLimit(
    `oauth:callback:${getClientIp(request)}`,
    RATE_LIMITS.OAUTH.limit,
    RATE_LIMITS.OAUTH.windowSeconds,
  );
  if (!rateLimit.allowed) {
    return redirectWithError(request, "rate_limited");
  }

  const config = getXOAuthConfig();
  if (!config) {
    return redirectWithError(request, "x_config_missing");
  }

  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const error = request.nextUrl.searchParams.get("error");

  if (error) {
    return redirectWithError(request, `x_oauth_${error}`);
  }

  if (!code || !state) {
    return redirectWithError(request, "x_oauth_missing_params");
  }

  const expectedState = request.cookies.get(X_STATE_COOKIE)?.value;
  const codeVerifier = request.cookies.get(X_VERIFIER_COOKIE)?.value;
  const redirectUriFromCookie = request.cookies.get(X_REDIRECT_URI_COOKIE)?.value;

  if (!expectedState || !codeVerifier || state !== expectedState) {
    return redirectWithError(request, "x_oauth_state_mismatch");
  }

  try {
    const token = await exchangeCodeForToken({
      code,
      codeVerifier,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      redirectUri: redirectUriFromCookie ?? config.redirectUri,
    });

    const me = await getXMe(token.access_token);
    
    // Check if user is already logged in (connecting another account)
    const existingSession = decodeXSession(request.cookies.get(getXSessionCookieName())?.value);

    log.info("X OAuth callback resolved profile", {
      xUserId: me.id,
      username: me.username,
      linkingToExistingUser: Boolean(existingSession?.userId),
    });

    const userId = await upsertUserAndXAccount({
      xUserId: me.id,
      username: me.username,
      displayName: me.name,
      profileImage: me.profile_image_url,
      accessToken: token.access_token,
      refreshToken: token.refresh_token,
      expiresIn: token.expires_in,
      scope: token.scope,
      existingUserId: existingSession?.userId, // Pass existing user ID if available
    });

    // When adding a second account, keep session pointing to the primary account
    // so getXAuthContext continues to work for all API calls
    const sessionXId = existingSession ? existingSession.id : me.id;
    const sessionUsername = existingSession ? existingSession.username : me.username;
    const sessionName = existingSession ? (existingSession.name ?? existingSession.username) : me.name;
    const sessionProfileImage = existingSession ? existingSession.profileImageUrl : me.profile_image_url;

    const xSessionCookie = encodeXSession({
      id: sessionXId,
      userId,
      username: sessionUsername,
      name: sessionName,
      profileImageUrl: sessionProfileImage,
    });

    const response = NextResponse.redirect(new URL("/dashboard/accounts", request.url));
    const secureCookie = process.env.NODE_ENV === "production";
    clearPkceCookies(response);
    response.cookies.set({
      name: getXSessionCookieName(),
      value: xSessionCookie,
      httpOnly: true,
      secure: secureCookie,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : "unknown";
    log.error("OAuth callback failed", { error: errorMsg });
    return redirectWithError(request, "x_oauth_failed");
  }
}
