import Link from "next/link";
import { Icon } from "@/src/components/ui/icon";
import { addDays, isDateKey, toJstInstant } from "@/src/lib/availability/time";
import { ApiError } from "@/src/lib/auth/http";
import { requireAdminPage } from "@/src/lib/auth/page";
import { listAdminReservations } from "@/src/lib/reservations/service";
import { parseAdminReservationsQuery, reservationStatuses } from "@/src/lib/reservations/validation";
import { AdminReservationFilter } from "../_components/admin-reservation-filter";
import { AdminReservationTable } from "../_components/admin-reservation-table";

const PAGE_LIMIT = 20;

function firstParam(value: string | string[] | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

export default async function AdminReservationsPage({
  searchParams,
}: PageProps<"/admin/reservations">) {
  await requireAdminPage();
  const query = await searchParams;

  const name = firstParam(query.name);
  const email = firstParam(query.email);
  const rawStatus = firstParam(query.status);
  const status = (reservationStatuses as readonly string[]).includes(rawStatus) ? rawStatus : "";
  const fromDate = isDateKey(firstParam(query.from)) ? firstParam(query.from) : "";
  const toDate = isDateKey(firstParam(query.to)) ? firstParam(query.to) : "";
  const requestedPage = Number(firstParam(query.page));
  const page = Number.isInteger(requestedPage) && requestedPage >= 1 ? requestedPage : 1;

  // 日付は表示用のJST日付（YYYY-MM-DD）で受け取り、終了日は当日を含めるため翌日0時を上限にする。
  const apiParams = new URLSearchParams({ page: String(page), limit: String(PAGE_LIMIT) });
  if (name) apiParams.set("name", name);
  if (email) apiParams.set("email", email);
  if (status) apiParams.set("status", status);
  if (fromDate) apiParams.set("from", toJstInstant(fromDate, "00:00"));
  if (toDate) apiParams.set("to", toJstInstant(addDays(toDate, 1), "00:00"));

  let result: Awaited<ReturnType<typeof listAdminReservations>>;
  try {
    result = await listAdminReservations(parseAdminReservationsQuery(apiParams));
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return (
      <div className="space-y-5">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">予約一覧</h1>
        <div className="admin-card px-6 py-10 text-center">
          <p className="text-sm font-semibold text-red-600">{error.message}</p>
          <Link href="/admin/reservations" className="mt-4 inline-block text-xs font-semibold text-blue-600">
            条件をリセットする
          </Link>
        </div>
      </div>
    );
  }

  const { reservations, pagination } = result;
  const totalPages = Math.max(1, Math.ceil(pagination.total / PAGE_LIMIT));

  function pageHref(targetPage: number): string {
    const params = new URLSearchParams();
    if (name) params.set("name", name);
    if (email) params.set("email", email);
    if (status) params.set("status", status);
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    params.set("page", String(targetPage));
    return `/admin/reservations?${params.toString()}`;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">予約一覧</h1>
        <p className="mt-1 text-xs text-slate-400">全ユーザーの予約を確認します。行をクリックすると詳細を表示します。</p>
      </div>

      <AdminReservationFilter
        defaults={{ name, email, status, from: fromDate, to: toDate }}
      />

      <AdminReservationTable
        reservations={reservations.map((reservation) => ({
          id: reservation.id,
          userName: reservation.user.name,
          userEmail: reservation.user.email,
          roomName: reservation.room.name,
          startAt: reservation.startAt.toISOString(),
          endAt: reservation.endAt.toISOString(),
          status: reservation.status,
        }))}
      />

      <nav aria-label="ページネーション" className="flex items-center justify-between text-xs text-slate-500">
        <p>
          全{pagination.total}件 ・ {page} / {totalPages} ページ
        </p>
        <div className="flex items-center gap-2">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="inline-flex h-9 items-center gap-1 rounded-md border border-slate-200 bg-white px-3 font-semibold hover:bg-slate-50">
              <Icon name="chevron" className="h-3.5 w-3.5 rotate-180" />
              前へ
            </Link>
          ) : (
            <span className="inline-flex h-9 items-center rounded-md border border-slate-100 px-3 text-slate-300">前へ</span>
          )}
          {page < totalPages ? (
            <Link href={pageHref(page + 1)} className="inline-flex h-9 items-center gap-1 rounded-md border border-slate-200 bg-white px-3 font-semibold hover:bg-slate-50">
              次へ
              <Icon name="chevron" className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <span className="inline-flex h-9 items-center rounded-md border border-slate-100 px-3 text-slate-300">次へ</span>
          )}
        </div>
      </nav>
    </div>
  );
}
