import { cookies } from "next/headers";
import { decodeXSession, getXSessionCookieName } from "../x/session";
import { getAdminClient } from "../db/admin";

export type XAuthContext = {
  userId: string;
  xUserId: string;
  username: string;
};

export async function getXAuthContext(): Promise<XAuthContext | null> {
  const cookieStore = await cookies();
  const session = decodeXSession(cookieStore.get(getXSessionCookieName())?.value);

  if (!session) {
    return null;
  }

  // If session has userId, use it directly (avoids 401 when secondary accounts are connected)
  if (session.userId) {
    const admin = getAdminClient();
    const { data, error } = await admin
      .from("users")
      .select("id,x_user_id,username")
      .eq("id", session.userId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return {
      userId: data.id,
      xUserId: data.x_user_id,
      username: data.username,
    };
  }

  // Fallback: look up by x_user_id (legacy sessions without userId)
  const admin = getAdminClient();
  const { data, error } = await admin
    .from("users")
    .select("id,x_user_id,username")
    .eq("x_user_id", session.id)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return {
    userId: data.id,
    xUserId: data.x_user_id,
    username: data.username,
  };
}
