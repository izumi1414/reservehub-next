import { z } from "zod";
import { ApiError } from "../auth/http";

const MAX_BIGINT = BigInt("9223372036854775807");

const roleSchema = z.enum(["USER", "ADMIN"], "権限はUSERまたはADMINで指定してください。");

export const updateUserRoleSchema = z
  .object({
    role: roleSchema,
  })
  .strict();

export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;

export function parseUserRoleFilter(params: URLSearchParams): UpdateUserRoleInput["role"] | undefined {
  const raw = params.get("role");
  if (raw === null || raw === "") return undefined;
  const result = roleSchema.safeParse(raw);
  if (!result.success) {
    throw new ApiError(400, "VALIDATION_ERROR", "権限はUSERまたはADMINで指定してください。");
  }
  return result.data;
}

// 不正なIDはBIGINTの範囲外エラーにせず、存在しないユーザーとして扱う。
export function parseUserId(raw: string): bigint {
  if (/^[1-9][0-9]{0,18}$/.test(raw)) {
    const id = BigInt(raw);
    if (id <= MAX_BIGINT) return id;
  }
  throw new ApiError(404, "NOT_FOUND", "ユーザーが見つかりません。");
}
