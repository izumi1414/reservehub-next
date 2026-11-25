import { NextRequest } from "next/server";
import { readSessionCookie } from "../../../../../src/lib/auth/cookie";
import { requireSameOrigin } from "../../../../../src/lib/auth/csrf";
import { handleApiError, jsonSuccess } from "../../../../../src/lib/auth/http";
import { requireUser } from "../../../../../src/lib/auth/session";
import { cancelReservation } from "../../../../../src/lib/reservations/service";
import { parseReservationId } from "../../../../../src/lib/reservations/validation";

// RES-03
export async function PATCH(
  request: NextRequest,
  context: RouteContext<"/api/reservations/[reservationId]/cancel">,
) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(readSessionCookie(request));
    const reservationId = parseReservationId((await context.params).reservationId);
    const reservation = await cancelReservation(user.id, reservationId);
    return jsonSuccess({ message: "予約をキャンセルしました", reservation });
  } catch (error) {
    return handleApiError(error);
  }
}
