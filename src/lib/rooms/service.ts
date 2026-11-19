import { Prisma } from "../../../app/generated/prisma/client";
import { ApiError } from "../auth/http";
import { prisma } from "../prisma";
import { hasActiveReservations } from "../reservations/active";
import { lockRoom, roomNotFound } from "./lock";
import type { CreateRoomInput, UpdateRoomInput } from "./validation";

const roomSelect = {
  id: true,
  name: true,
  description: true,
  capacity: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.RoomSelect;

type RoomRecord = Prisma.RoomGetPayload<{ select: typeof roomSelect }>;

export type RoomView = Omit<RoomRecord, "id"> & { id: string };

export function toRoomView(room: RoomRecord): RoomView {
  return { ...room, id: room.id.toString() };
}

function isNameConflict(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function nameConflict(): ApiError {
  return new ApiError(409, "ROOM_NAME_ALREADY_EXISTS", "同じ名称の会議室が既に存在します。");
}

export async function listRooms(options: { includeInactive: boolean }): Promise<RoomView[]> {
  const rooms = await prisma.room.findMany({
    where: { deletedAt: null, ...(options.includeInactive ? {} : { isActive: true }) },
    select: roomSelect,
    orderBy: { id: "asc" },
  });
  return rooms.map(toRoomView);
}

export async function findRoom(roomId: bigint): Promise<RoomView | null> {
  const room = await prisma.room.findFirst({
    where: { id: roomId, deletedAt: null },
    select: roomSelect,
  });
  return room ? toRoomView(room) : null;
}

export async function getRoom(roomId: bigint): Promise<RoomView> {
  const room = await findRoom(roomId);
  if (!room) {
    throw roomNotFound();
  }
  return room;
}

export async function createRoom(input: CreateRoomInput): Promise<RoomView> {
  try {
    const room = await prisma.room.create({ data: input, select: roomSelect });
    return toRoomView(room);
  } catch (error) {
    throw isNameConflict(error) ? nameConflict() : error;
  }
}

export async function updateRoom(roomId: bigint, input: UpdateRoomInput): Promise<RoomView> {
  try {
    return await prisma.$transaction(async (tx) => {
      await lockRoom(tx, roomId);
      const room = await tx.room.update({ where: { id: roomId }, data: input, select: roomSelect });
      return toRoomView(room);
    });
  } catch (error) {
    throw isNameConflict(error) ? nameConflict() : error;
  }
}

export async function setRoomActive(roomId: bigint, isActive: boolean): Promise<RoomView> {
  return prisma.$transaction(async (tx) => {
    const current = await lockRoom(tx, roomId);
    if (current.isActive !== isActive) {
      if (!isActive && (await hasActiveReservations(tx, roomId))) {
        throw new ApiError(
          409,
          "ROOM_HAS_ACTIVE_RESERVATIONS",
          "予約が存在する会議室は利用停止にできません。",
        );
      }
      await tx.room.update({ where: { id: roomId }, data: { isActive } });
    }
    const room = await tx.room.findUniqueOrThrow({ where: { id: roomId }, select: roomSelect });
    return toRoomView(room);
  });
}

export async function deleteRoom(roomId: bigint): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockRoom(tx, roomId);
    if (await hasActiveReservations(tx, roomId)) {
      throw new ApiError(409, "ROOM_HAS_ACTIVE_RESERVATIONS", "予約が存在する会議室は削除できません。");
    }
    await tx.room.update({ where: { id: roomId }, data: { deletedAt: new Date() } });
  });
}
