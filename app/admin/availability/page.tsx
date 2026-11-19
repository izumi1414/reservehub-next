import Link from "next/link";
import { Icon } from "@/src/components/ui/icon";
import { requireAdminPage } from "@/src/lib/auth/page";
import { listAvailability } from "@/src/lib/availability/service";
import {
  addDays,
  getWeekStart,
  isDateKey,
  toJstInstant,
} from "@/src/lib/availability/time";
import { listRooms } from "@/src/lib/rooms/service";
import { AvailabilityManager } from "../_components/availability-manager";

export default async function AvailabilityPage({
  searchParams,
}: PageProps<"/admin/availability">) {
  await requireAdminPage();
  const rooms = await listRooms({ includeInactive: true });
  const query = await searchParams;
  const rawRoomId = typeof query.room === "string" ? query.room : "";
  const selectedRoom = rooms.find((room) => room.id === rawRoomId) ?? rooms[0];

  if (!selectedRoom) {
    return (
      <div className="admin-card flex flex-col items-center px-6 py-16 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <Icon name="room" className="h-6 w-6" />
        </span>
        <h1 className="mt-4 text-lg font-bold text-slate-800">会議室がまだ登録されていません</h1>
        <p className="mt-1 text-xs text-slate-400">先に会議室を登録してから、利用可能時間を設定してください。</p>
        <Link
          href="/admin/rooms/new"
          className="mt-5 inline-flex h-9 items-center rounded-md bg-blue-600 px-4 text-xs font-semibold text-white"
        >
          会議室を登録する
        </Link>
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
    includeInactive: true,
  });

  return (
    <AvailabilityManager
      rooms={rooms.map((room) => ({ id: room.id, name: room.name, isActive: room.isActive }))}
      roomId={selectedRoom.id}
      weekStart={weekStart}
      availabilities={result.availabilities.map((item) => ({
        id: item.id,
        startAt: item.startAt.toISOString(),
        endAt: item.endAt.toISOString(),
      }))}
      reservations={result.reservations.map((item) => ({
        id: item.id,
        startAt: item.startAt.toISOString(),
        endAt: item.endAt.toISOString(),
        status: item.status,
      }))}
    />
  );
}
