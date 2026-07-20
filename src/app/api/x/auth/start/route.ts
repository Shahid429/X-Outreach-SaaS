import { NextResponse } from "next/server";
import {
  buildXAuthorizeUrl,
  createPkceChallenge,
  generatePkceVerifier,
  generateState,
  getXOAuthConfig,
} from "../../../../../lib/x/oauth";
import { RATE_LIMITS, checkRateLimit, getClientIp } from "../../../../../lib/security/rate-limit";

const X_STATE_COOKIE = "x_oauth_state";
const X_VERIFIER_COOKIE = "x_oauth_verifier";
const X_REDIRECT_URI_COOKIE = "x_oauth_redirect_uri";

export async function GET(request: Request) {
  const rateLimit = await checkRateLimit(
    `oauth:start:${getClientIp(request)}`,
    RATE_LIMITS.OAUTH.limit,
    RATE_LIMITS.OAUTH.windowSeconds,
  );
  if (!rateLimit.allowed) {
    return NextResponse.redirect(new URL("/login?error=rate_limited", request.url));
  }

  const config = getXOAuthConfig();
  if (!config) {
    return NextResponse.redirect(new URL("/login?error=x_config_missing", request.url));
  }

  const secureCookie = process.env.NODE_ENV === "production";

  const state = generateState();
  const codeVerifier = generatePkceVerifier();
  const codeChallenge = createPkceChallenge(codeVerifier);

  const redirectUri = new URL(config.redirectUri);
  redirectUri.protocol = request.url.startsWith("https") ? "https:" : "http:";
  redirectUri.host = new URL(request.url).host;

  const authorizeUrl = buildXAuthorizeUrl({
    clientId: config.clientId,
    redirectUri: redirectUri.toString(),
    state,
    codeChallenge,
  });

  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set({
    name: X_STATE_COOKIE,
    value: state,
    httpOnly: true,
    secure: secureCookie,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 10,
  });
  response.cookies.set({
    name: X_VERIFIER_COOKIE,
    value: codeVerifier,
    httpOnly: true,
    secure: secureCookie,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 10,
  });
  response.cookies.set({
    name: X_REDIRECT_URI_COOKIE,
    value: redirectUri.toString(),
    httpOnly: true,
    secure: secureCookie,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 10,
  });

  return response;
}
