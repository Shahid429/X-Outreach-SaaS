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
