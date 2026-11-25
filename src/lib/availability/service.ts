import { Prisma, ReservationStatus } from "../../../app/generated/prisma/client";
import { ApiError } from "../auth/http";
import { prisma } from "../prisma";
import { completeFinishedReservations } from "../reservations/completion";
import { lockRoom, roomNotFound } from "../rooms/lock";
import type { AvailabilityRangeInput, BatchAvailabilityInput } from "./validation";

const availabilitySelect = {
  id: true,
  roomId: true,
  startAt: true,
  endAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.RoomAvailabilitySelect;

type AvailabilityRecord = Prisma.RoomAvailabilityGetPayload<{ select: typeof availabilitySelect }>;

export type AvailabilityView = Omit<AvailabilityRecord, "id" | "roomId"> & {
  id: string;
  roomId: string;
};

type ReservationView = {
  id: string;
  startAt: Date;
  endAt: Date;
  status: ReservationStatus;
};

export function toAvailabilityView(availability: AvailabilityRecord): AvailabilityView {
  return {
    ...availability,
    id: availability.id.toString(),
    roomId: availability.roomId.toString(),
  };
}

function availabilityNotFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", "利用可能時間が見つかりません。");
}

function overlapConflict(): ApiError {
  return new ApiError(
    409,
    "AVAILABILITY_OVERLAP",
    "同じ会議室に重複する利用可能時間が既に登録されています。",
  );
}

function reservationConflict(): ApiError {
  return new ApiError(
    409,
    "AVAILABILITY_HAS_ACTIVE_RESERVATIONS",
    "予約が存在する時間帯は変更・削除できません。",
  );
}

function inactiveRoom(): ApiError {
  return new ApiError(409, "ROOM_INACTIVE", "利用停止中の会議室には利用可能時間を登録できません。");
}

function invalidStopRange(): ApiError {
  return new ApiError(400, "INVALID_STOP_RANGE", "停止時間は元の予約可能時間内で指定してください。");
}

export function isExclusionConflict(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === "P2004" || error.code === "P2002" || error.code === "P2039")
  );
}

function validateNoOverlap(ranges: AvailabilityRangeInput[]) {
  const sorted = [...ranges].sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
  for (let index = 1; index < sorted.length; index += 1) {
    if (sorted[index].startAt < sorted[index - 1].endAt) {
      throw overlapConflict();
    }
  }
}

async function assertNoActiveReservations(
  tx: Prisma.TransactionClient,
  roomId: bigint,
  range: AvailabilityRangeInput,
) {
  const reservation = await tx.reservation.findFirst({
    where: {
      roomId,
      status: { not: ReservationStatus.CANCELED },
      startAt: { lt: range.endAt },
      endAt: { gt: range.startAt },
    },
    select: { id: true },
  });
  if (reservation) throw reservationConflict();
}

async function lockAvailability(
  tx: Prisma.TransactionClient,
  availabilityId: bigint,
): Promise<AvailabilityRecord> {
  const target = await tx.roomAvailability.findUnique({
    where: { id: availabilityId },
    select: { roomId: true },
  });
  if (!target) throw availabilityNotFound();

  await lockRoom(tx, target.roomId);
  const rows = await tx.$queryRaw<AvailabilityRecord[]>`
    SELECT
      id,
      room_id AS "roomId",
      start_at AS "startAt",
      end_at AS "endAt",
      created_at AS "createdAt",
      updated_at AS "updatedAt"
    FROM room_availabilities
    WHERE id = ${availabilityId}
    FOR UPDATE
  `;
  const row = rows[0];
  if (!row) throw availabilityNotFound();
  return {
    id: row.id,
    roomId: row.roomId,
    startAt: row.startAt,
    endAt: row.endAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listAvailability(options: {
  roomId: bigint;
  from: Date;
  to: Date;
  includeReservations: boolean;
  includeInactive: boolean;
}) {
  const room = await prisma.room.findFirst({
    where: {
      id: options.roomId,
      deletedAt: null,
      ...(options.includeInactive ? {} : { isActive: true }),
    },
    select: { id: true },
  });
  if (!room) throw roomNotFound();

  await completeFinishedReservations({ roomId: options.roomId });
  const [availabilities, reservations] = await Promise.all([
    prisma.roomAvailability.findMany({
      where: {
        roomId: options.roomId,
        startAt: { lt: options.to },
        endAt: { gt: options.from },
      },
      select: availabilitySelect,
      orderBy: [{ startAt: "asc" }, { endAt: "asc" }],
    }),
    options.includeReservations
      ? prisma.reservation.findMany({
          where: {
            roomId: options.roomId,
            status: { not: ReservationStatus.CANCELED },
            startAt: { lt: options.to },
            endAt: { gt: options.from },
          },
          select: { id: true, startAt: true, endAt: true, status: true },
          orderBy: [{ startAt: "asc" }, { endAt: "asc" }],
        })
      : Promise.resolve([]),
  ]);

  return {
    roomId: options.roomId.toString(),
    availabilities: availabilities.map(toAvailabilityView),
    reservations: reservations.map(
      (reservation): ReservationView => ({ ...reservation, id: reservation.id.toString() }),
    ),
  };
}

export async function createAvailabilities(
  roomId: bigint,
  input: BatchAvailabilityInput,
): Promise<AvailabilityView[]> {
  validateNoOverlap(input.availabilities);
  try {
    return await prisma.$transaction(async (tx) => {
      const room = await lockRoom(tx, roomId);
      if (!room.isActive) throw inactiveRoom();

      const result = await tx.roomAvailability.createManyAndReturn({
        data: input.availabilities.map((range) => ({ roomId, ...range })),
        select: availabilitySelect,
      });
      return result
        .sort((a, b) => a.startAt.getTime() - b.startAt.getTime())
        .map(toAvailabilityView);
    });
  } catch (error) {
    throw isExclusionConflict(error) ? overlapConflict() : error;
  }
}

export async function updateAvailability(
  availabilityId: bigint,
  input: AvailabilityRangeInput,
): Promise<AvailabilityView> {
  try {
    return await prisma.$transaction(async (tx) => {
      const current = await lockAvailability(tx, availabilityId);
      await assertNoActiveReservations(tx, current.roomId, {
        startAt: current.startAt,
        endAt: current.endAt,
      });
      const updated = await tx.roomAvailability.update({
        where: { id: availabilityId },
        data: input,
        select: availabilitySelect,
      });
      return toAvailabilityView(updated);
    });
  } catch (error) {
    throw isExclusionConflict(error) ? overlapConflict() : error;
  }
}

export async function deleteAvailability(availabilityId: bigint): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const current = await lockAvailability(tx, availabilityId);
    await assertNoActiveReservations(tx, current.roomId, {
      startAt: current.startAt,
      endAt: current.endAt,
    });
    await tx.roomAvailability.delete({ where: { id: availabilityId } });
  });
}

export async function stopAvailability(
  availabilityId: bigint,
  input: AvailabilityRangeInput,
): Promise<AvailabilityView[]> {
  return prisma.$transaction(async (tx) => {
    const current = await lockAvailability(tx, availabilityId);
    if (input.startAt < current.startAt || input.endAt > current.endAt) {
      throw invalidStopRange();
    }

    await assertNoActiveReservations(tx, current.roomId, input);
    await tx.roomAvailability.delete({ where: { id: availabilityId } });

    const ranges = [
      ...(input.startAt > current.startAt
        ? [{ startAt: current.startAt, endAt: input.startAt }]
        : []),
      ...(input.endAt < current.endAt
        ? [{ startAt: input.endAt, endAt: current.endAt }]
        : []),
    ];
    if (ranges.length === 0) return [];

    const result = await tx.roomAvailability.createManyAndReturn({
      data: ranges.map((range) => ({ roomId: current.roomId, ...range })),
      select: availabilitySelect,
    });
    return result.map(toAvailabilityView);
  });
}
