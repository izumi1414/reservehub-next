import { Prisma, ReservationStatus } from "../../../app/generated/prisma/client";

// キャンセル済み以外（RESERVED / COMPLETED）を「有効な予約」として扱う。
export const ACTIVE_RESERVATION_FILTER = {
  status: { not: ReservationStatus.CANCELED },
} satisfies Prisma.ReservationWhereInput;

export async function hasActiveReservations(tx: Prisma.TransactionClient, roomId: bigint): Promise<boolean> {
  const reservation = await tx.reservation.findFirst({
    where: { roomId, ...ACTIVE_RESERVATION_FILTER },
    select: { id: true },
  });
  return reservation !== null;
}
