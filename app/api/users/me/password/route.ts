import { NextRequest } from "next/server";
import { readSessionCookie } from "../../../../../src/lib/auth/cookie";
import { requireSameOrigin } from "../../../../../src/lib/auth/csrf";
import { handleApiError, jsonSuccess, parseJson } from "../../../../../src/lib/auth/http";
import { requireUser } from "../../../../../src/lib/auth/session";
import { changeOwnPassword } from "../../../../../src/lib/users/service";
import { changePasswordSchema } from "../../../../../src/lib/users/validation";

// USER-03
export async function PATCH(request: NextRequest) {
  try {
    requireSameOrigin(request);
    const token = readSessionCookie(request);
    const user = await requireUser(token);
    const input = await parseJson(request, changePasswordSchema);
    await changeOwnPassword(user.id, token ?? "", input);
    return jsonSuccess({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
