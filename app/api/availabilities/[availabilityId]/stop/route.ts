import { NextRequest } from "next/server";
import { readSessionCookie } from "../../../../../src/lib/auth/cookie";
import { requireSameOrigin } from "../../../../../src/lib/auth/csrf";
import { handleApiError, jsonSuccess, parseJson } from "../../../../../src/lib/auth/http";
import { requireAdmin } from "../../../../../src/lib/auth/session";
import { stopAvailability } from "../../../../../src/lib/availability/service";
import {
  availabilityRangeSchema,
  parseAvailabilityId,
} from "../../../../../src/lib/availability/validation";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ availabilityId: string }> },
) {
  try {
    requireSameOrigin(request);
    await requireAdmin(readSessionCookie(request));
    const availabilityId = parseAvailabilityId((await context.params).availabilityId);
    const input = await parseJson(request, availabilityRangeSchema);
    return jsonSuccess({ availabilities: await stopAvailability(availabilityId, input) });
  } catch (error) {
    return handleApiError(error);
  }
}
