import Link from "next/link";
import { Icon } from "@/src/components/ui/icon";
import { reservationStatuses } from "@/src/lib/reservations/validation";
import { reservationStatusLabels } from "./reservation-status";

type FilterDefaults = {
  name: string;
  email: string;
  status: string;
  from: string;
  to: string;
};

const inputClass =
  "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

// GETフォームでURLクエリに反映するため、クライアントJSなしで動作する。
export function AdminReservationFilter({ defaults }: { defaults: FilterDefaults }) {
  return (
    <form method="get" action="/admin/reservations" className="admin-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
      <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500 lg:col-span-1">
        ユーザー名
        <input name="name" defaultValue={defaults.name} maxLength={100} className={inputClass} />
      </label>
      <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500 lg:col-span-1">
        メールアドレス
        <input name="email" type="email" defaultValue={defaults.email} maxLength={255} className={inputClass} />
      </label>
      <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500">
        状態
        <select name="status" defaultValue={defaults.status} className={inputClass}>
          <option value="">すべて</option>
          {reservationStatuses.map((status) => (
            <option key={status} value={status}>
              {reservationStatusLabels[status]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500">
        開始日（から）
        <input name="from" type="date" defaultValue={defaults.from} className={inputClass} />
      </label>
      <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500">
        開始日（まで）
        <input name="to" type="date" defaultValue={defaults.to} className={inputClass} />
      </label>
      <div className="flex items-end gap-2">
        <button
          type="submit"
          className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
        >
          <Icon name="search" className="h-3.5 w-3.5" />
          検索
        </button>
        <Link
          href="/admin/reservations"
          className="inline-flex h-9 items-center justify-center rounded-md border border-slate-200 px-3 text-xs font-semibold text-slate-500 hover:bg-slate-50"
        >
          リセット
        </Link>
      </div>
    </form>
  );
}
