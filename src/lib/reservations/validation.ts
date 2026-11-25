import { z, type ZodType } from "zod";
import { ApiError } from "../auth/http";
import { instantSchema } from "../availability/validation";

const MAX_BIGINT = BigInt("9223372036854775807");
const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const MAX_RESERVATION_MS = 8 * 60 * 60 * 1000;

export const reservationStatuses = ["RESERVED", "CANCELED", "COMPLETED"] as const;
const reservationStatusSchema = z.enum(reservationStatuses, "予約状態はRESERVED・CANCELED・COMPLETEDのいずれかで指定してください。");

const positiveIntSchema = (message: string) =>
  z
    .number(message)
    .int(message)
    .positive(message)
    .max(Number.MAX_SAFE_INTEGER, message);

export const createReservationSchema = z
  .object({
    roomId: positiveIntSchema("会議室IDは正の整数で指定してください。"),
    startAt: instantSchema("開始日時はタイムゾーン付きの日時で指定してください。"),
    endAt: instantSchema("終了日時はタイムゾーン付きの日時で指定してください。"),
  })
  .strict()
  .refine(({ startAt, endAt }) => startAt < endAt, {
    message: "終了日時は開始日時より後にしてください。",
    path: ["endAt"],
  })
  .refine(
    ({ startAt, endAt }) =>
      startAt.getTime() % THIRTY_MINUTES_MS === 0 && endAt.getTime() % THIRTY_MINUTES_MS === 0,
    { message: "予約は30分単位の時間で指定してください。", path: ["startAt"] },
  )
  .refine(({ startAt, endAt }) => endAt.getTime() - startAt.getTime() <= MAX_RESERVATION_MS, {
    message: "予約は1回につき8時間以内で指定してください。",
    path: ["endAt"],
  });

export type CreateReservationInput = z.infer<typeof createReservationSchema>;

const pageParamSchema = z
  .string("ページ番号は整数で指定してください。")
  .regex(/^[1-9][0-9]{0,8}$/, "ページ番号は1以上の整数で指定してください。");

const limitParamSchema = z
  .string("取得件数は整数で指定してください。")
  .regex(/^[1-9][0-9]{0,2}$/, "取得件数は1〜100の整数で指定してください。")
  .refine((value) => Number(value) <= 100, "取得件数は100件以内にしてください。");

const adminReservationQuerySchema = z
  .object({
    name: z.string().trim().max(100, "名前は100文字以内で指定してください。").optional(),
    email: z.string().trim().max(255, "メールアドレスは255文字以内で指定してください。").optional(),
    status: reservationStatusSchema.optional(),
    from: instantSchema("fromはタイムゾーン付きの日時で指定してください。").optional(),
    to: instantSchema("toはタイムゾーン付きの日時で指定してください。").optional(),
    page: pageParamSchema.optional(),
    limit: limitParamSchema.optional(),
  })
  .refine((value) => !value.from || !value.to || value.from < value.to, {
    message: "toはfromより後にしてください。",
    path: ["to"],
  });

export type AdminReservationQuery = {
  name?: string;
  email?: string;
  status?: (typeof reservationStatuses)[number];
  from?: Date;
  to?: Date;
  page: number;
  limit: number;
};

function parseWith<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ApiError(400, "VALIDATION_ERROR", result.error.issues[0]?.message ?? "入力内容を確認してください。");
  }
  return result.data;
}

export function parseMyReservationsQuery(status: string | null) {
  if (status === null || status === "") return undefined;
  return parseWith(reservationStatusSchema, status);
}

export function parseAdminReservationsQuery(params: URLSearchParams): AdminReservationQuery {
  const parsed = parseWith(adminReservationQuerySchema, {
    name: params.get("name") ?? undefined,
    email: params.get("email") ?? undefined,
    status: emptyToUndefined(params.get("status")),
    from: emptyToUndefined(params.get("from")),
    to: emptyToUndefined(params.get("to")),
    page: emptyToUndefined(params.get("page")),
    limit: emptyToUndefined(params.get("limit")),
  });
  return {
    name: parsed.name || undefined,
    email: parsed.email || undefined,
    status: parsed.status,
    from: parsed.from,
    to: parsed.to,
    page: parsed.page ? Number(parsed.page) : 1,
    limit: parsed.limit ? Number(parsed.limit) : 20,
  };
}

// 不正なIDは存在しない予約として扱う（BIGINT範囲外エラーにしない）。
export function parseReservationId(raw: string): bigint {
  if (/^[1-9][0-9]{0,18}$/.test(raw)) {
    const id = BigInt(raw);
    if (id <= MAX_BIGINT) return id;
  }
  throw new ApiError(404, "NOT_FOUND", "予約が見つかりません。");
}

function emptyToUndefined(value: string | null): string | undefined {
  return value === null || value === "" ? undefined : value;
}
