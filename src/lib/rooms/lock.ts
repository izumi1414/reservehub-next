import { Prisma } from "../../../app/generated/prisma/client";
import { ApiError } from "../auth/http";

export function roomNotFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", "会議室が見つかりません。");
}

export async function lockRoom(tx: Prisma.TransactionClient, roomId: bigint) {
  const rows = await tx.$queryRaw<{ is_active: boolean }[]>`
    SELECT is_active
    FROM rooms
    WHERE id = ${roomId} AND deleted_at IS NULL
    FOR UPDATE
  `;
  const room = rows[0];
  if (!room) throw roomNotFound();
  return { isActive: room.is_active };
}

// 予約登録用。停止・削除との競合は防ぎつつ、他の予約登録とは並行できる。
export async function lockRoomForShare(tx: Prisma.TransactionClient, roomId: bigint) {
  const rows = await tx.$queryRaw<{ is_active: boolean }[]>`
    SELECT is_active
    FROM rooms
    WHERE id = ${roomId} AND deleted_at IS NULL
    FOR SHARE
  `;
  const room = rows[0];
  if (!room) throw roomNotFound();
  return { isActive: room.is_active };
}
