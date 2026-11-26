import { NextRequest } from "next/server";
import { readSessionCookie } from "../../../../src/lib/auth/cookie";
import { handleApiError, jsonSuccess } from "../../../../src/lib/auth/http";
import { requireAdmin } from "../../../../src/lib/auth/session";
import { listUsers } from "../../../../src/lib/users/service";
import { parseUserRoleFilter } from "../../../../src/lib/users/validation";

// ADMIN-USER-01
export async function GET(request: NextRequest) {
  try {
    await requireAdmin(readSessionCookie(request));
    const role = parseUserRoleFilter(request.nextUrl.searchParams);
    return jsonSuccess({ users: await listUsers({ role }) });
  } catch (error) {
    return handleApiError(error);
  }
}
