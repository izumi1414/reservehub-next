import { requireUserPage } from "@/src/lib/auth/page";
import { getDeadline, listMyReservations } from "@/src/lib/reservations/service";
import { ReservationList } from "../_components/reservation-list";

// U-04: 予約一覧画面。キャンセル可否はサーバー側で締切時刻を基に判定する。
export default async function ReservationListPage() {
  const user = await requireUserPage();
  const reservations = await listMyReservations(user.id);
  const now = new Date();

  return (
    <div className="mx-auto max-w-[1000px] space-y-5 px-4 py-6 md:px-7 md:py-8">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">予約一覧</h1>
        <p className="mt-1 text-xs text-slate-400">自分の予約を確認できます。キャンセルは利用日の前日23:59まで可能です。</p>
      </div>
      <ReservationList
        reservations={reservations.map((reservation) => ({
          id: reservation.id,
          roomName: reservation.room.name,
          startAt: reservation.startAt.toISOString(),
          endAt: reservation.endAt.toISOString(),
          status: reservation.status,
          cancelable: reservation.status === "RESERVED" && now.getTime() <= getDeadline(reservation.startAt).getTime(),
        }))}
      />
    </div>
  );
}
