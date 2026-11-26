import { NextRequest } from "next/server";
import { clearSessionCookie, readSessionCookie } from "../../../../src/lib/auth/cookie";
import { requireSameOrigin } from "../../../../src/lib/auth/csrf";
import { handleApiError, jsonSuccess, parseJson } from "../../../../src/lib/auth/http";
import { requireUser } from "../../../../src/lib/auth/session";
import { deleteOwnAccount, getOwnProfile, updateOwnProfile } from "../../../../src/lib/users/service";
import { updateProfileSchema } from "../../../../src/lib/users/validation";

// USER-01
export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(readSessionCookie(request));
    return jsonSuccess({ user: await getOwnProfile(user.id) });
  } catch (error) {
    return handleApiError(error);
  }
}

// USER-02
export async function PATCH(request: NextRequest) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(readSessionCookie(request));
    const input = await parseJson(request, updateProfileSchema);
    return jsonSuccess({ user: await updateOwnProfile(user.id, input) });
  } catch (error) {
    return handleApiError(error);
  }
}

// USER-04
export async function DELETE(request: NextRequest) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(readSessionCookie(request));
    await deleteOwnAccount(user.id);
    const response = jsonSuccess({ ok: true });
    clearSessionCookie(response);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
