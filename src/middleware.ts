import { NextResponse, type NextRequest } from "next/server";
import { getAppGateCookieName, verifyGateCookieValue } from "./lib/security/app-gate";

// Site-wide password gate. Runs before every request except the paths listed
// in `matcher` below. This is unrelated to X OAuth (src/lib/x/session.ts) --
// it protects the app from being reachable at all, not any one user's data.
export async function middleware(request: NextRequest) {
  const cookie = request.cookies.get(getAppGateCookieName())?.value;
  if (await verifyGateCookieValue(cookie)) {
    return NextResponse.next();
  }

  const unlockUrl = new URL("/unlock", request.url);
  unlockUrl.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(unlockUrl);
}

export const config = {
  matcher: [
    // Brand images and icons stay public so the unlock page can show the logo.
    "/((?!unlock|api/unlock|api/cron|_next/static|_next/image|favicon.ico|brand/|icon.png|apple-icon.png|opengraph-image.png).*)",
  ],
};
