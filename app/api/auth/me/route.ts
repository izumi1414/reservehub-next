import { NextRequest } from "next/server";
import { readSessionCookie } from "../../../../src/lib/auth/cookie";
import { handleApiError, jsonSuccess } from "../../../../src/lib/auth/http";
import { requireUser } from "../../../../src/lib/auth/session";

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(readSessionCookie(request));
    return jsonSuccess({ user: { ...user, id: user.id.toString() } });
  } catch (error) {
    return handleApiError(error);
  }
}
