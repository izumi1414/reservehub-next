import { z } from "zod";
import { ApiError } from "../auth/http";

const MAX_BIGINT = BigInt("9223372036854775807");
const ISO_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;

export function instantSchema(message: string) {
  return z
    .string(message)
    .refine((value) => ISO_WITH_OFFSET.test(value) && Number.isFinite(Date.parse(value)), message)
    .transform((value) => new Date(value));
}

const rangeShape = {
  startAt: instantSchema("開始日時はタイムゾーン付きの日時で指定してください。"),
  endAt: instantSchema("終了日時はタイムゾーン付きの日時で指定してください。"),
};

export const availabilityRangeSchema = z
  .object(rangeShape)
  .strict()
  .refine(({ startAt, endAt }) => startAt < endAt, {
    message: "終了日時は開始日時より後にしてください。",
    path: ["endAt"],
  });

export const batchAvailabilitySchema = z
  .object({
    availabilities: z
      .array(availabilityRangeSchema, "利用可能時間の配列を指定してください。")
      .min(1, "利用可能時間を1件以上指定してください。")
      .max(50, "一度に登録できる利用可能時間は50件以内です。"),
  })
  .strict();

export type AvailabilityRangeInput = z.infer<typeof availabilityRangeSchema>;
export type BatchAvailabilityInput = z.infer<typeof batchAvailabilitySchema>;

export function parseAvailabilityId(raw: string): bigint {
  const id = parsePositiveBigInt(raw);
  if (id === null) {
    throw new ApiError(404, "NOT_FOUND", "利用可能時間が見つかりません。");
  }
  return id;
}

export function parseRoomAvailabilityQuery(from: string | null, to: string | null) {
  const query = z
    .object({
      from: instantSchema("fromはタイムゾーン付きの日時で指定してください。"),
      to: instantSchema("toはタイムゾーン付きの日時で指定してください。"),
    })
    .safeParse({ from, to });

  if (!query.success) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      query.error.issues[0]?.message ?? "取得期間を指定してください。",
    );
  }
  if (query.data.from >= query.data.to) {
    throw new ApiError(400, "VALIDATION_ERROR", "toはfromより後にしてください。");
  }
  if (query.data.to.getTime() - query.data.from.getTime() > 31 * 24 * 60 * 60 * 1000) {
    throw new ApiError(400, "VALIDATION_ERROR", "取得期間は31日以内にしてください。");
  }
  return query.data;
}

function parsePositiveBigInt(raw: string): bigint | null {
  if (!/^[1-9][0-9]{0,18}$/.test(raw)) return null;
  const id = BigInt(raw);
  return id <= MAX_BIGINT ? id : null;
}
