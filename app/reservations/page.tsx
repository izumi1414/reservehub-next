import Link from "next/link";
import { Icon } from "@/src/components/ui/icon";
import { requireUserPage } from "@/src/lib/auth/page";
import { listAvailability } from "@/src/lib/availability/service";
import {
  addDays,
  getWeekStart,
  isDateKey,
  toJstDate,
  toJstInstant,
} from "@/src/lib/availability/time";
import { listRooms } from "@/src/lib/rooms/service";
import { ReservationCalendar } from "./_components/reservation-calendar";

// U-01: 予約枠確認画面
export default async function ReservationsPage({ searchParams }: PageProps<"/reservations">) {
  await requireUserPage();
  const rooms = await listRooms({ includeInactive: false });
  const query = await searchParams;
  const rawRoomId = typeof query.room === "string" ? query.room : "";
  const selectedRoom = rooms.find((room) => room.id === rawRoomId) ?? rooms[0];

  if (!selectedRoom) {
    return (
      <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <Icon name="room" className="h-6 w-6" />
        </span>
        <h1 className="mt-4 text-lg font-bold text-slate-800">予約可能な会議室がありません</h1>
        <p className="mt-1 text-xs text-slate-400">管理者が会議室を登録し、利用を開始するまでお待ちください。</p>
        <Link href="/reservations/list" className="mt-5 text-xs font-semibold text-blue-600 hover:underline">予約一覧を見る</Link>
      </div>
    );
  }

  const rawWeek = typeof query.week === "string" ? query.week : "";
  const weekStart = isDateKey(rawWeek)
    ? getWeekStart(new Date(`${rawWeek}T00:00:00+09:00`))
    : getWeekStart();
  const result = await listAvailability({
    roomId: BigInt(selectedRoom.id),
    from: new Date(toJstInstant(weekStart, "00:00")),
    to: new Date(toJstInstant(addDays(weekStart, 7), "00:00")),
    includeReservations: true,
    includeInactive: false,
  });

  return (
    <ReservationCalendar
      rooms={rooms.map((room) => ({ id: room.id, name: room.name }))}
      roomId={selectedRoom.id}
      weekStart={weekStart}
      today={toJstDate(new Date().toISOString())}
      availabilities={result.availabilities.map((item) => ({
        id: item.id,
        startAt: item.startAt.toISOString(),
        endAt: item.endAt.toISOString(),
      }))}
      reservations={result.reservations.map((item) => ({
        id: item.id,
        startAt: item.startAt.toISOString(),
        endAt: item.endAt.toISOString(),
      }))}
    />
  );
}
