import { NextRequest } from "next/server";
import { clearSessionCookie, readSessionCookie } from "../../../../src/lib/auth/cookie";
import { requireSameOrigin } from "../../../../src/lib/auth/csrf";
import { AuthError } from "../../../../src/lib/auth/errors";
import { handleApiError, jsonSuccess } from "../../../../src/lib/auth/http";
import { requireUser, revokeSession } from "../../../../src/lib/auth/session";

export async function POST(request: NextRequest) {
  try {
    requireSameOrigin(request);
    const token = readSessionCookie(request);
    if (!token) {
      throw new AuthError("UNAUTHORIZED", "ログインが必要です。");
    }
    await requireUser(token);
    await revokeSession(token);

    const response = jsonSuccess({ message: "ログアウトしました" });
    clearSessionCookie(response);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
