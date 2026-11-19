import { NextRequest } from "next/server";
import { readSessionCookie } from "../../../../src/lib/auth/cookie";
import { requireSameOrigin } from "../../../../src/lib/auth/csrf";
import { handleApiError, jsonSuccess, parseJson } from "../../../../src/lib/auth/http";
import { requireAdmin } from "../../../../src/lib/auth/session";
import {
  deleteAvailability,
  updateAvailability,
} from "../../../../src/lib/availability/service";
import {
  availabilityRangeSchema,
  parseAvailabilityId,
} from "../../../../src/lib/availability/validation";

// AVAIL-03
export async function PATCH(
  request: NextRequest,
  context: RouteContext<"/api/availabilities/[availabilityId]">,
) {
  try {
    requireSameOrigin(request);
    await requireAdmin(readSessionCookie(request));
    const availabilityId = parseAvailabilityId((await context.params).availabilityId);
    const input = await parseJson(request, availabilityRangeSchema);
    return jsonSuccess({ availability: await updateAvailability(availabilityId, input) });
  } catch (error) {
    return handleApiError(error);
  }
}

// AVAIL-04
export async function DELETE(
  request: NextRequest,
  context: RouteContext<"/api/availabilities/[availabilityId]">,
) {
  try {
    requireSameOrigin(request);
    await requireAdmin(readSessionCookie(request));
    const availabilityId = parseAvailabilityId((await context.params).availabilityId);
    await deleteAvailability(availabilityId);
    return jsonSuccess({ message: "利用可能時間を削除しました" });
  } catch (error) {
    return handleApiError(error);
  }
}
