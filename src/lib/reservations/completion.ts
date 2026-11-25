import { Prisma, ReservationStatus } from "../../../app/generated/prisma/client";
import { prisma } from "../prisma";

// 終了時刻を過ぎたRESERVEDをCOMPLETEDに更新する（参照時の遅延更新）。
export async function completeFinishedReservations(where: Prisma.ReservationWhereInput = {}) {
  await prisma.reservation.updateMany({
    where: { ...where, status: ReservationStatus.RESERVED, endAt: { lt: new Date() } },
    data: { status: ReservationStatus.COMPLETED },
  });
}
