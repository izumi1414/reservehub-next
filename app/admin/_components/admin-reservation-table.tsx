"use client";

import { useState } from "react";
import { formatDateKey, toJstDate, toJstTime } from "@/src/lib/availability/time";
import { AdminReservationDetailDialog } from "./admin-reservation-detail-dialog";
import { reservationStatusClasses, reservationStatusLabels } from "./reservation-status";

type ReservationRow = {
  id: string;
  userName: string;
  userEmail: string;
  roomName: string;
  startAt: string;
  endAt: string;
  status: "RESERVED" | "CANCELED" | "COMPLETED";
};

function StatusBadge({ status }: { status: ReservationRow["status"] }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${reservationStatusClasses[status]}`}>
      {reservationStatusLabels[status]}
    </span>
  );
}

function formatSchedule(reservation: ReservationRow) {
  const date = formatDateKey(toJstDate(reservation.startAt));
  return `${date} ${toJstTime(reservation.startAt)} – ${toJstTime(reservation.endAt)}`;
}

export function AdminReservationTable({ reservations }: { reservations: ReservationRow[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (reservations.length === 0) {
    return (
      <div className="admin-card px-6 py-16 text-center text-xs text-slate-400">
        条件に一致する予約はありません。
      </div>
    );
  }

  return (
    <>
      <div className="admin-card hidden overflow-hidden md:block">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-100 bg-slate-50 text-[11px] text-slate-400">
            <tr>
              <th className="px-4 py-3 font-semibold">日時</th>
              <th className="px-4 py-3 font-semibold">会議室</th>
              <th className="px-4 py-3 font-semibold">ユーザー</th>
              <th className="px-4 py-3 font-semibold">状態</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {reservations.map((reservation) => (
              <tr
                key={reservation.id}
                onClick={() => setSelectedId(reservation.id)}
                className="cursor-pointer hover:bg-slate-50"
              >
                <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-800">{formatSchedule(reservation)}</td>
                <td className="px-4 py-3 text-slate-600">{reservation.roomName}</td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-slate-800">{reservation.userName}</p>
                  <p className="text-[11px] text-slate-400">{reservation.userEmail}</p>
                </td>
                <td className="px-4 py-3"><StatusBadge status={reservation.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-3 md:hidden">
        {reservations.map((reservation) => (
          <li key={reservation.id}>
            <button
              type="button"
              onClick={() => setSelectedId(reservation.id)}
              className="admin-card w-full space-y-2 px-4 py-3 text-left"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-800">{formatSchedule(reservation)}</p>
                <StatusBadge status={reservation.status} />
              </div>
              <p className="text-xs text-slate-600">{reservation.roomName}</p>
              <p className="text-[11px] text-slate-400">{reservation.userName} · {reservation.userEmail}</p>
            </button>
          </li>
        ))}
      </ul>

      <AdminReservationDetailDialog
        reservationId={selectedId}
        onClose={() => setSelectedId(null)}
      />
    </>
  );
}
