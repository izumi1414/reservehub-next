import { UserRole } from "../../../../../app/generated/prisma/client";
import { NextRequest } from "next/server";
import { readSessionCookie } from "../../../../../src/lib/auth/cookie";
import { handleApiError, jsonSuccess } from "../../../../../src/lib/auth/http";
import { requireUser } from "../../../../../src/lib/auth/session";
import { listAvailability } from "../../../../../src/lib/availability/service";
import { parseRoomAvailabilityQuery } from "../../../../../src/lib/availability/validation";
import { parseRoomId } from "../../../../../src/lib/rooms/validation";

// AVAIL-01
export async function GET(
  request: NextRequest,
  context: RouteContext<"/api/rooms/[roomId]/availability">,
) {
  try {
    const user = await requireUser(readSessionCookie(request));
    const roomId = parseRoomId((await context.params).roomId);
    const { from, to } = parseRoomAvailabilityQuery(
      request.nextUrl.searchParams.get("from"),
      request.nextUrl.searchParams.get("to"),
    );
    const isAdmin = user.role === UserRole.ADMIN;
    return jsonSuccess(
      await listAvailability({
        roomId,
        from,
        to,
        includeReservations: true,
        includeInactive: isAdmin,
      }),
    );
  } catch (error) {
    return handleApiError(error);
  }
}
