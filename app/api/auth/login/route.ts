import { NextRequest } from "next/server";
import { setSessionCookie } from "../../../../src/lib/auth/cookie";
import { requireSameOrigin } from "../../../../src/lib/auth/csrf";
import { ApiError, handleApiError, jsonSuccess, parseJson } from "../../../../src/lib/auth/http";
import { enforceAuthRateLimit } from "../../../../src/lib/auth/rate-limit";
import { loginUser } from "../../../../src/lib/auth/service";
import { loginSchema } from "../../../../src/lib/auth/validation";

export async function POST(request: NextRequest) {
  try {
    requireSameOrigin(request);
    const input = await parseJson(request, loginSchema);
    await enforceAuthRateLimit(request, input.email);
    const result = await loginUser(input);
    if (!result) {
      throw new ApiError(401, "UNAUTHORIZED", "メールアドレスまたはパスワードが正しくありません。");
    }

    const response = jsonSuccess({
      user: {
        ...result.user,
        id: result.user.id.toString(),
      },
    });
    setSessionCookie(response, result.session.token, result.session.expiresAt);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
