import { Prisma } from "../../../app/generated/prisma/client";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { AuthError } from "./errors";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function parseJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  if (request.body === null) {
    throw new ApiError(400, "VALIDATION_ERROR", "JSON形式のリクエストを送信してください。");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new ApiError(400, "VALIDATION_ERROR", "JSON形式のリクエストを送信してください。");
    }
    throw error;
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "入力内容を確認してください。";
    throw new ApiError(400, "VALIDATION_ERROR", message);
  }
  return parsed.data;
}

export function jsonSuccess(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export function jsonError(status: number, code: string, message: string): NextResponse {
  return errorResponse(status, code, message);
}

export function handleApiError(error: unknown): NextResponse {
  unstable_rethrow(error);

  if (error instanceof ApiError) {
    return errorResponse(error.status, error.code, error.message);
  }
  if (error instanceof AuthError) {
    return errorResponse(error.status, error.code, error.message);
  }
  if (error instanceof ZodError) {
    return errorResponse(400, "VALIDATION_ERROR", error.issues[0]?.message ?? "入力内容を確認してください。");
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return errorResponse(409, "CONFLICT", "指定された情報は既に登録されています。");
  }

  console.error("Authentication API failed", {
    errorName: error instanceof Error ? error.name : "UnknownError",
  });
  return errorResponse(500, "INTERNAL_SERVER_ERROR", "サーバー内部でエラーが発生しました。");
}

function errorResponse(status: number, code: string, message: string): NextResponse {
  return NextResponse.json(
    { error: { code, message } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
