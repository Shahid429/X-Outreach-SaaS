import { getXAuthContext } from "../../../../lib/auth/x-auth-context";

export async function GET() {
  const auth = await getXAuthContext();
  if (!auth) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  return Response.json({ userId: auth.userId, username: auth.username, xUserId: auth.xUserId });
}
