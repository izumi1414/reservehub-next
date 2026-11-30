import { Prisma, UserRole } from "../../../app/generated/prisma/client";
import { AuthError } from "../auth/errors";
import { ApiError } from "../auth/http";

function inactiveUser(): AuthError {
  return new AuthError("UNAUTHORIZED", "ログインが必要です。");
}

// 予約登録用。アカウント削除との競合は防ぎつつ、他の予約登録とは並行できる。
// 削除済みの場合、待機後の再評価で行が条件から外れるため確実に弾ける。
export async function lockActiveUserForShare(tx: Prisma.TransactionClient, userId: bigint): Promise<void> {
  const rows = await tx.$queryRaw<{ id: bigint }[]>`
    SELECT id
    FROM users
    WHERE id = ${userId} AND deleted_at IS NULL
    FOR SHARE
  `;
  if (rows.length === 0) throw inactiveUser();
}

// アカウント削除用。予約登録（FOR SHARE）とは直列化される。
export async function lockActiveUserForUpdate(
  tx: Prisma.TransactionClient,
  userId: bigint,
): Promise<{ role: UserRole; is_initial_admin: boolean }> {
  const rows = await tx.$queryRaw<{ role: UserRole; is_initial_admin: boolean }[]>`
    SELECT role, is_initial_admin
    FROM users
    WHERE id = ${userId} AND deleted_at IS NULL
    FOR UPDATE
  `;
  const user = rows[0];
  if (!user) throw new ApiError(404, "NOT_FOUND", "ユーザーが見つかりません。");
  return user;
}
