import { NextRequest } from "next/server";
import { readSessionCookie } from "../../../src/lib/auth/cookie";
import { requireSameOrigin } from "../../../src/lib/auth/csrf";
import { ApiError, handleApiError, jsonSuccess, parseJson } from "../../../src/lib/auth/http";
import { requireAdmin, requireUser } from "../../../src/lib/auth/session";
import { createRoom, listRooms } from "../../../src/lib/rooms/service";
import { createRoomSchema } from "../../../src/lib/rooms/validation";

// ROOM-01: USERには利用可能な会議室のみ返す。停止中も含める includeInactive=true は管理者専用。
export async function GET(request: NextRequest) {
  try {
    const token = readSessionCookie(request);
    const includeInactiveParam = request.nextUrl.searchParams.get("includeInactive");
    if (includeInactiveParam !== null && includeInactiveParam !== "true" && includeInactiveParam !== "false") {
      throw new ApiError(400, "VALIDATION_ERROR", "includeInactiveにはtrueまたはfalseを指定してください。");
    }
    const includeInactive = includeInactiveParam === "true";

    if (includeInactive) {
      await requireAdmin(token);
    } else {
      await requireUser(token);
    }
    return jsonSuccess({ rooms: await listRooms({ includeInactive }) });
  } catch (error) {
    return handleApiError(error);
  }
}

// ROOM-03
export async function POST(request: NextRequest) {
  try {
    requireSameOrigin(request);
    await requireAdmin(readSessionCookie(request));
    const input = await parseJson(request, createRoomSchema);
    return jsonSuccess({ room: await createRoom(input) }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
