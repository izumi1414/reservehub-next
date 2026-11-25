import { redirect } from "next/navigation";
import { listRooms } from "@/src/lib/rooms/service";
import { instantSchema } from "@/src/lib/availability/validation";
import { createReservationSchema } from "@/src/lib/reservations/validation";

export type SearchParams = Record<string, string | string[] | undefined>;

export type Booking = {
  roomId: string;
  roomName: string;
  startAt: Date;
  endAt: Date;
};

function read(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

// 確認画面で使う予約内容。不正なパラメータや存在しない会議室は枠選択画面へ戻す。
export async function resolveBooking(query: SearchParams): Promise<Booking> {
  // 日時を個別に変換してから全体を検証する（不正な日時が文字列のまま全体のrefineに渡らないようにする）。
  const startAt = instantSchema("").safeParse(read(query.startAt));
  const endAt = instantSchema("").safeParse(read(query.endAt));
  if (!startAt.success || !endAt.success) redirect("/reservations");

  const parsed = createReservationSchema.safeParse({
    roomId: Number(read(query.room)),
    startAt: startAt.data.toISOString(),
    endAt: endAt.data.toISOString(),
  });
  if (!parsed.success) redirect("/reservations");

  const roomId = String(parsed.data.roomId);
  const room = (await listRooms({ includeInactive: false })).find((item) => item.id === roomId);
  if (!room) redirect("/reservations");

  return { roomId, roomName: room.name, startAt: parsed.data.startAt, endAt: parsed.data.endAt };
}

export function bookingQuery(booking: Booking) {
  return new URLSearchParams({
    room: booking.roomId,
    startAt: booking.startAt.toISOString(),
    endAt: booking.endAt.toISOString(),
  }).toString();
}
