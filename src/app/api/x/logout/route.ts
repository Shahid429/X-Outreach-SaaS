import { NextResponse } from "next/server";
import { getXSessionCookieName } from "../../../../lib/x/session";

export async function POST(request: Request) {
  const response = NextResponse.redirect(new URL("/login", request.url));
  response.cookies.set({
    name: getXSessionCookieName(),
    value: "",
    maxAge: 0,
    path: "/",
  });
  return response;
}
