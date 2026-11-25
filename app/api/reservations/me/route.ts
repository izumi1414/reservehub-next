import { NextRequest } from "next/server";
import { readSessionCookie } from "../../../../src/lib/auth/cookie";
import { handleApiError, jsonSuccess } from "../../../../src/lib/auth/http";
import { requireUser } from "../../../../src/lib/auth/session";
import { listMyReservations } from "../../../../src/lib/reservations/service";
import { parseMyReservationsQuery } from "../../../../src/lib/reservations/validation";

// RES-02
export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(readSessionCookie(request));
    const status = parseMyReservationsQuery(request.nextUrl.searchParams.get("status"));
    return jsonSuccess({ reservations: await listMyReservations(user.id, status) });
  } catch (error) {
    return handleApiError(error);
  }
}
