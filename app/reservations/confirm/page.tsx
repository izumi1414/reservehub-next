import { Icon } from "@/src/components/ui/icon";
import { requireUserPage } from "@/src/lib/auth/page";
import { toJstDate } from "@/src/lib/availability/time";
import { BookingSummary } from "../_components/booking-summary";
import { ReservationConfirmForm } from "../_components/reservation-confirm-form";
import { resolveBooking } from "../_lib/booking";

// U-02の確認ステップ：内容を確認して予約を確定する
export default async function ConfirmReservationPage({ searchParams }: PageProps<"/reservations/confirm">) {
  const user = await requireUserPage();
  const booking = await resolveBooking(await searchParams);

  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-6 md:px-7 md:py-8">
      <div>
        <h1 className="flex items-center gap-3 text-xl font-bold tracking-tight text-slate-900">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <Icon name="info" className="h-5 w-5" />
          </span>
          予約内容の確認
        </h1>
        <p className="mt-1 text-xs text-slate-400">内容に間違いがなければ「予約を確定する」を押してください。</p>
      </div>

      <BookingSummary booking={booking} user={{ name: user.name, email: user.email }} />

      <ReservationConfirmForm
        roomId={booking.roomId}
        startAt={booking.startAt.toISOString()}
        endAt={booking.endAt.toISOString()}
        backHref={`/reservations?room=${booking.roomId}&week=${toJstDate(booking.startAt.toISOString())}`}
      />
    </div>
  );
}
