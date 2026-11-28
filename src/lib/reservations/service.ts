import { Prisma, ReservationStatus } from "../../../app/generated/prisma/client";
import { ApiError } from "../auth/http";
import { isExclusionConflict } from "../availability/service";
import { addDays, toJstDate } from "../availability/time";
import { prisma } from "../prisma";
import { lockRoomForShare } from "../rooms/lock";
import { lockActiveUserForShare } from "../users/lock";
import { completeFinishedReservations } from "./completion";
import type { AdminReservationQuery, CreateReservationInput } from "./validation";

const reservationSelect = {
  id: true,
  roomId: true,
  startAt: true,
  endAt: true,
  status: true,
} satisfies Prisma.ReservationSelect;

type ReservationRecord = Prisma.ReservationGetPayload<{ select: typeof reservationSelect }>;

export type ReservationView = {
  id: string;
  roomId: string;
  startAt: Date;
  endAt: Date;
  status: ReservationStatus;
};

function toReservationView(reservation: ReservationRecord): ReservationView {
  return {
    id: reservation.id.toString(),
    roomId: reservation.roomId.toString(),
    startAt: reservation.startAt,
    endAt: reservation.endAt,
    status: reservation.status,
  };
}

// 利用日の前日23:59 JST。予約登録・キャンセルの締切に使う。
export function getDeadline(startAt: Date): Date {
  const usageDate = toJstDate(startAt.toISOString());
  return new Date(`${addDays(usageDate, -1)}T23:59:00+09:00`);
}

function deadlinePassed(): ApiError {
  return new ApiError(403, "RESERVATION_DEADLINE_PASSED", "予約期限を過ぎているため、この操作はできません。");
}

function reservationConflict(): ApiError {
  return new ApiError(409, "RESERVATION_CONFLICT", "指定された時間帯は既に予約されています。");
}

function outsideAvailability(): ApiError {
  return new ApiError(409, "OUTSIDE_AVAILABILITY", "予約時間が利用可能時間の範囲外です。");
}

function inactiveRoom(): ApiError {
  return new ApiError(409, "ROOM_INACTIVE", "利用停止中の会議室は予約できません。");
}

function reservationNotFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", "予約が見つかりません。");
}


export async function createReservation(
  userId: bigint,
  input: CreateReservationInput,
): Promise<ReservationView> {
  const roomId = BigInt(input.roomId);
  try {
    return await prisma.$transaction(async (tx) => {
      // ロック順序は users → rooms（トランザクション設計 2-4）。
      await lockActiveUserForShare(tx, userId);
      const room = await lockRoomForShare(tx, roomId);
      if (!room.isActive) throw inactiveRoom();

      if (new Date() > getDeadline(input.startAt)) throw deadlinePassed();

      // 隣接する利用可能時間は連結して扱うため、開始から終了まで途切れず覆われているかを確認する。
      const availabilities = await tx.roomAvailability.findMany({
        where: { roomId, startAt: { lt: input.endAt }, endAt: { gt: input.startAt } },
        select: { startAt: true, endAt: true },
        orderBy: { startAt: "asc" },
      });
      let coveredUntil = input.startAt.getTime();
      for (const availability of availabilities) {
        if (availability.startAt.getTime() <= coveredUntil && availability.endAt.getTime() > coveredUntil) {
          coveredUntil = availability.endAt.getTime();
        }
      }
      if (coveredUntil < input.endAt.getTime()) throw outsideAvailability();

      const reservation = await tx.reservation.create({
        data: { userId, roomId, startAt: input.startAt, endAt: input.endAt },
        select: reservationSelect,
      });
      return toReservationView(reservation);
    });
  } catch (error) {
    throw isExclusionConflict(error) ? reservationConflict() : error;
  }
}

export async function listMyReservations(userId: bigint, status?: ReservationStatus) {
  await completeFinishedReservations({ userId });
  const reservations = await prisma.reservation.findMany({
    where: { userId, ...(status ? { status } : {}) },
    select: {
      id: true,
      startAt: true,
      endAt: true,
      status: true,
      room: { select: { id: true, name: true } },
    },
    orderBy: [{ startAt: "desc" }, { id: "desc" }],
  });
  return reservations.map((reservation) => ({
    id: reservation.id.toString(),
    room: { id: reservation.room.id.toString(), name: reservation.room.name },
    startAt: reservation.startAt,
    endAt: reservation.endAt,
    status: reservation.status,
  }));
}

// 他ユーザーの予約は存在しないものとして null を返す。
export async function findMyReservation(userId: bigint, reservationId: bigint) {
  const reservation = await prisma.reservation.findFirst({
    where: { id: reservationId, userId },
    select: {
      id: true,
      startAt: true,
      endAt: true,
      status: true,
      room: { select: { name: true } },
    },
  });
  if (!reservation) return null;
  return {
    id: reservation.id.toString(),
    roomName: reservation.room.name,
    startAt: reservation.startAt,
    endAt: reservation.endAt,
    status: reservation.status,
  };
}

export async function cancelReservation(userId: bigint, reservationId: bigint) {
  return prisma.$transaction(async (tx) => {
    // 所有者の照合と行ロックを同時に行い、同時キャンセルによる二重更新を防ぐ。
    const rows = await tx.$queryRaw<{ id: bigint; status: ReservationStatus; startAt: Date }[]>`
      SELECT id, status, start_at AS "startAt"
      FROM reservations
      WHERE id = ${reservationId} AND user_id = ${userId}
      FOR UPDATE
    `;
    const current = rows[0];
    if (!current) throw reservationNotFound();
    if (current.status !== ReservationStatus.RESERVED) {
      throw new ApiError(409, "RESERVATION_NOT_CANCELABLE", "この予約はキャンセルできません。");
    }
    if (new Date() > getDeadline(current.startAt)) throw deadlinePassed();

    const updated = await tx.reservation.update({
      where: { id: reservationId },
      data: { status: ReservationStatus.CANCELED },
      select: { id: true, status: true },
    });
    return { id: updated.id.toString(), status: updated.status };
  });
}

// 一覧は全件を書き換えず、終了済みのRESERVEDを参照時にCOMPLETEDとして扱う。
export async function listAdminReservations(query: AdminReservationQuery) {
  const now = new Date();
  const where: Prisma.ReservationWhereInput = {};
  if (query.status === ReservationStatus.RESERVED) {
    where.status = ReservationStatus.RESERVED;
    where.endAt = { gte: now };
  } else if (query.status === ReservationStatus.COMPLETED) {
    where.OR = [
      { status: ReservationStatus.COMPLETED },
      { status: ReservationStatus.RESERVED, endAt: { lt: now } },
    ];
  } else if (query.status) {
    where.status = query.status;
  }
  if (query.from || query.to) {
    where.startAt = {
      ...(query.from ? { gte: query.from } : {}),
      ...(query.to ? { lt: query.to } : {}),
    };
  }
  const userWhere: Prisma.UserWhereInput = {
    ...(query.name ? { name: { contains: query.name, mode: "insensitive" } } : {}),
    ...(query.email ? { email: { contains: query.email, mode: "insensitive" } } : {}),
  };
  if (Object.keys(userWhere).length > 0) where.user = userWhere;

  const [total, reservations] = await prisma.$transaction([
    prisma.reservation.count({ where }),
    prisma.reservation.findMany({
      where,
      select: {
        id: true,
        startAt: true,
        endAt: true,
        status: true,
        user: { select: { id: true, name: true, email: true } },
        room: { select: { id: true, name: true } },
      },
      orderBy: [{ startAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
  ]);

  return {
    reservations: reservations.map((reservation) => ({
      id: reservation.id.toString(),
      user: { id: reservation.user.id.toString(), name: reservation.user.name, email: reservation.user.email },
      room: { id: reservation.room.id.toString(), name: reservation.room.name },
      startAt: reservation.startAt,
      endAt: reservation.endAt,
      status:
        reservation.status === ReservationStatus.RESERVED && reservation.endAt < now
          ? ReservationStatus.COMPLETED
          : reservation.status,
    })),
    pagination: { page: query.page, limit: query.limit, total },
  };
}

export async function getAdminReservation(reservationId: bigint) {
  await completeFinishedReservations({ id: reservationId });
  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    select: {
      id: true,
      startAt: true,
      endAt: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      user: { select: { id: true, name: true, email: true, role: true } },
      room: { select: { id: true, name: true } },
    },
  });
  if (!reservation) throw reservationNotFound();
  return {
    id: reservation.id.toString(),
    user: {
      id: reservation.user.id.toString(),
      name: reservation.user.name,
      email: reservation.user.email,
      role: reservation.user.role,
    },
    room: { id: reservation.room.id.toString(), name: reservation.room.name },
    startAt: reservation.startAt,
    endAt: reservation.endAt,
    status: reservation.status,
    createdAt: reservation.createdAt,
    updatedAt: reservation.updatedAt,
  };
}
