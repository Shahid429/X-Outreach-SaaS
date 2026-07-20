import { getXAuthContext } from "../../../../lib/auth/x-auth-context";
import { UNAUTHORIZED } from "../../../../lib/http/api-error";

export async function GET() {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }
  return Response.json({ userId: auth.userId, username: auth.username, xUserId: auth.xUserId });
}
