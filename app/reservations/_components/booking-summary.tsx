import { toJstDate, toJstTime } from "@/src/lib/availability/time";
import type { Booking } from "../_lib/booking";

type Props = {
  booking: Pick<Booking, "roomName" | "startAt" | "endAt">;
  user: { name: string; email: string };
};

export function BookingSummary({ booking, user }: Props) {
  const minutes = (booking.endAt.getTime() - booking.startAt.getTime()) / 60000;
  const duration = `${Math.floor(minutes / 60)}時間${minutes % 60 ? `${minutes % 60}分` : ""}`;
  const rows = [
    { label: "会議室", value: booking.roomName },
    { label: "日付", value: toJstDate(booking.startAt.toISOString()) },
    {
      label: "時間",
      value: `${toJstTime(booking.startAt.toISOString())} 〜 ${toJstTime(booking.endAt.toISOString())}（${duration}）`,
    },
    { label: "氏名", value: user.name },
    { label: "メールアドレス", value: user.email },
  ];

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <dl className="divide-y divide-slate-100">
        {rows.map((row) => (
          <div key={row.label} className="grid grid-cols-[120px_1fr] gap-4 px-5 py-4 text-sm">
            <dt className="text-xs font-semibold text-slate-500">{row.label}</dt>
            <dd className="break-all font-semibold text-slate-800">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
