import { NextRequest } from "next/server";
import { readSessionCookie } from "../../../../../../src/lib/auth/cookie";
import { requireSameOrigin } from "../../../../../../src/lib/auth/csrf";
import { handleApiError, jsonSuccess, parseJson } from "../../../../../../src/lib/auth/http";
import { requireAdmin } from "../../../../../../src/lib/auth/session";
import { createAvailabilities } from "../../../../../../src/lib/availability/service";
import { batchAvailabilitySchema } from "../../../../../../src/lib/availability/validation";
import { parseRoomId } from "../../../../../../src/lib/rooms/validation";

// AVAIL-02
export async function POST(
  request: NextRequest,
  context: RouteContext<"/api/rooms/[roomId]/availability/batch">,
) {
  try {
    requireSameOrigin(request);
    await requireAdmin(readSessionCookie(request));
    const roomId = parseRoomId((await context.params).roomId);
    const input = await parseJson(request, batchAvailabilitySchema);
    return jsonSuccess({ availabilities: await createAvailabilities(roomId, input) }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
