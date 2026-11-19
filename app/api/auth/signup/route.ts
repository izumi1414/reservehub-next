import { Prisma } from "../../../../app/generated/prisma/client";
import { NextRequest } from "next/server";
import { requireSameOrigin } from "../../../../src/lib/auth/csrf";
import { handleApiError, jsonError, jsonSuccess, parseJson } from "../../../../src/lib/auth/http";
import { registerUser } from "../../../../src/lib/auth/service";
import { signupSchema } from "../../../../src/lib/auth/validation";

export async function POST(request: NextRequest) {
  try {
    requireSameOrigin(request);
    const input = await parseJson(request, signupSchema);
    await registerUser(input);
    return jsonSuccess({ message: "ユーザー登録が完了しました" }, 201);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return jsonError(409, "EMAIL_ALREADY_EXISTS", "このメールアドレスは既に登録されています。");
    }
    return handleApiError(error);
  }
}
