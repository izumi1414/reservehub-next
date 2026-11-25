import { NextRequest } from "next/server";
import { readSessionCookie } from "../../../../src/lib/auth/cookie";
import { handleApiError, jsonSuccess } from "../../../../src/lib/auth/http";
import { requireAdmin } from "../../../../src/lib/auth/session";
import { listAdminReservations } from "../../../../src/lib/reservations/service";
import { parseAdminReservationsQuery } from "../../../../src/lib/reservations/validation";

// ADMIN-RES-01
export async function GET(request: NextRequest) {
  try {
    await requireAdmin(readSessionCookie(request));
    const query = parseAdminReservationsQuery(request.nextUrl.searchParams);
    return jsonSuccess(await listAdminReservations(query));
  } catch (error) {
    return handleApiError(error);
  }
}
