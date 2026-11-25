import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/src/components/ui/icon";
import { requireUserPage } from "@/src/lib/auth/page";
import { findMyReservation } from "@/src/lib/reservations/service";
import { BookingSummary } from "../_components/booking-summary";

// 予約完了画面。予約IDは本人の予約のみ参照できる。
export default async function ReservationCompletePage({ searchParams }: PageProps<"/reservations/complete">) {
  const user = await requireUserPage();
  const { id } = await searchParams;
  if (typeof id !== "string" || !/^[1-9][0-9]{0,18}$/.test(id)) notFound();

  const reservation = await findMyReservation(user.id, BigInt(id));
  if (!reservation) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-6 md:px-7 md:py-8">
      <div className="flex flex-col items-center py-4 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <Icon name="info" className="h-6 w-6" />
        </span>
        <h1 className="mt-4 text-xl font-bold tracking-tight text-slate-900">予約が完了しました</h1>
        <p className="mt-1 text-xs text-slate-400">予約内容は予約一覧からも確認できます。</p>
      </div>

      <BookingSummary
        booking={{ roomName: reservation.roomName, startAt: reservation.startAt, endAt: reservation.endAt }}
        user={{ name: user.name, email: user.email }}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          href="/reservations/list"
          className="flex h-11 items-center justify-center rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          予約確認へ
        </Link>
        <Link
          href="/reservations"
          className="flex h-11 items-center justify-center rounded-lg bg-blue-600 text-xs font-bold text-white hover:bg-blue-700"
        >
          予約画面へ
        </Link>
      </div>
    </div>
  );
}
