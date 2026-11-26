import { NextRequest } from "next/server";
import { readSessionCookie } from "../../../../../../src/lib/auth/cookie";
import { requireSameOrigin } from "../../../../../../src/lib/auth/csrf";
import { handleApiError, jsonSuccess, parseJson } from "../../../../../../src/lib/auth/http";
import { requireAdmin } from "../../../../../../src/lib/auth/session";
import { updateUserRole } from "../../../../../../src/lib/users/service";
import { parseUserId, updateUserRoleSchema } from "../../../../../../src/lib/users/validation";

// ADMIN-USER-02
export async function PATCH(request: NextRequest, context: RouteContext<"/api/admin/users/[userId]/role">) {
  try {
    requireSameOrigin(request);
    const actor = await requireAdmin(readSessionCookie(request));
    const userId = parseUserId((await context.params).userId);
    const { role } = await parseJson(request, updateUserRoleSchema);
    return jsonSuccess({ user: await updateUserRole(actor.id, userId, role) });
  } catch (error) {
    return handleApiError(error);
  }
}
