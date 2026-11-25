import { NextRequest } from "next/server";
import { readSessionCookie } from "../../../src/lib/auth/cookie";
import { requireSameOrigin } from "../../../src/lib/auth/csrf";
import { handleApiError, jsonSuccess, parseJson } from "../../../src/lib/auth/http";
import { requireUser } from "../../../src/lib/auth/session";
import { createReservation } from "../../../src/lib/reservations/service";
import { createReservationSchema } from "../../../src/lib/reservations/validation";

// RES-01
export async function POST(request: NextRequest) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(readSessionCookie(request));
    const input = await parseJson(request, createReservationSchema);
    return jsonSuccess({ reservation: await createReservation(user.id, input) }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
