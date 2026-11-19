import { NextRequest } from "next/server";
import { readSessionCookie } from "../../../../src/lib/auth/cookie";
import { requireSameOrigin } from "../../../../src/lib/auth/csrf";
import { handleApiError, jsonSuccess, parseJson } from "../../../../src/lib/auth/http";
import { requireAdmin } from "../../../../src/lib/auth/session";
import { deleteRoom, getRoom, updateRoom } from "../../../../src/lib/rooms/service";
import { parseRoomId, updateRoomSchema } from "../../../../src/lib/rooms/validation";

// ROOM-02
export async function GET(request: NextRequest, context: RouteContext<"/api/rooms/[roomId]">) {
  try {
    await requireAdmin(readSessionCookie(request));
    const roomId = parseRoomId((await context.params).roomId);
    return jsonSuccess({ room: await getRoom(roomId) });
  } catch (error) {
    return handleApiError(error);
  }
}

// ROOM-04
export async function PATCH(request: NextRequest, context: RouteContext<"/api/rooms/[roomId]">) {
  try {
    requireSameOrigin(request);
    await requireAdmin(readSessionCookie(request));
    const roomId = parseRoomId((await context.params).roomId);
    const input = await parseJson(request, updateRoomSchema);
    return jsonSuccess({ room: await updateRoom(roomId, input) });
  } catch (error) {
    return handleApiError(error);
  }
}

// ROOM-06
export async function DELETE(request: NextRequest, context: RouteContext<"/api/rooms/[roomId]">) {
  try {
    requireSameOrigin(request);
    await requireAdmin(readSessionCookie(request));
    const roomId = parseRoomId((await context.params).roomId);
    await deleteRoom(roomId);
    return jsonSuccess({ message: "会議室を削除しました" });
  } catch (error) {
    return handleApiError(error);
  }
}
