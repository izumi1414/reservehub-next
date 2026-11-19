import { NextRequest } from "next/server";
import { readSessionCookie } from "../../../../../src/lib/auth/cookie";
import { requireSameOrigin } from "../../../../../src/lib/auth/csrf";
import { handleApiError, jsonSuccess, parseJson } from "../../../../../src/lib/auth/http";
import { requireAdmin } from "../../../../../src/lib/auth/session";
import { setRoomActive } from "../../../../../src/lib/rooms/service";
import { parseRoomId, roomStatusSchema } from "../../../../../src/lib/rooms/validation";

// ROOM-05
export async function PATCH(request: NextRequest, context: RouteContext<"/api/rooms/[roomId]/status">) {
  try {
    requireSameOrigin(request);
    await requireAdmin(readSessionCookie(request));
    const roomId = parseRoomId((await context.params).roomId);
    const { isActive } = await parseJson(request, roomStatusSchema);
    return jsonSuccess({ room: await setRoomActive(roomId, isActive) });
  } catch (error) {
    return handleApiError(error);
  }
}
