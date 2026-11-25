import { NextRequest } from "next/server";
import { readSessionCookie } from "../../../../../src/lib/auth/cookie";
import { handleApiError, jsonSuccess } from "../../../../../src/lib/auth/http";
import { requireAdmin } from "../../../../../src/lib/auth/session";
import { getAdminReservation } from "../../../../../src/lib/reservations/service";
import { parseReservationId } from "../../../../../src/lib/reservations/validation";

// ADMIN-RES-02
export async function GET(
  request: NextRequest,
  context: RouteContext<"/api/admin/reservations/[reservationId]">,
) {
  try {
    await requireAdmin(readSessionCookie(request));
    const reservationId = parseReservationId((await context.params).reservationId);
    return jsonSuccess({ reservation: await getAdminReservation(reservationId) });
  } catch (error) {
    return handleApiError(error);
  }
}
