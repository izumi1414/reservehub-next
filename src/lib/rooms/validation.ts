import { z } from "zod";
import { ApiError } from "../auth/http";

const MAX_BIGINT = BigInt("9223372036854775807");

const nameSchema = z
  .string("会議室名を入力してください。")
  .trim()
  .min(1, "会議室名を入力してください。")
  .max(100, "会議室名は100文字以内にしてください。");

const descriptionSchema = z.string("説明は文字列で入力してください。").trim().max(1000, "説明は1000文字以内にしてください。");

const capacitySchema = z
  .number("定員は数値で入力してください。")
  .int("定員は整数で入力してください。")
  .min(1, "定員は1以上にしてください。")
  .max(1000, "定員は1000以下にしてください。");

export const createRoomSchema = z
  .object({
    name: nameSchema,
    description: descriptionSchema.default(""),
    capacity: capacitySchema,
  })
  .strict();

export const updateRoomSchema = z
  .object({
    name: nameSchema.optional(),
    description: descriptionSchema.optional(),
    capacity: capacitySchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "変更する項目を指定してください。");

export const roomStatusSchema = z
  .object({
    isActive: z.boolean("isActiveはtrueまたはfalseで指定してください。"),
  })
  .strict();

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;

// 不正なIDはBIGINTの範囲外エラーにせず、存在しない会議室として扱う。
export function tryParseRoomId(raw: string): bigint | null {
  if (/^[1-9][0-9]{0,18}$/.test(raw)) {
    const id = BigInt(raw);
    if (id <= MAX_BIGINT) {
      return id;
    }
  }
  return null;
}

export function parseRoomId(raw: string): bigint {
  const id = tryParseRoomId(raw);
  if (id === null) {
    throw new ApiError(404, "NOT_FOUND", "会議室が見つかりません。");
  }
  return id;
}
