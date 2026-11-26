"use client";

import { useEffect, useRef, useState } from "react";
import { ErrorMessage } from "@/src/components/ui/error-message";
import { formatDateKey, toJstDate, toJstTime } from "@/src/lib/availability/time";
import { requestJson } from "@/src/lib/client/request-json";
import { reservationStatusClasses, reservationStatusLabels } from "./reservation-status";

type ReservationDetail = {
  id: string;
  startAt: string;
  endAt: string;
  status: "RESERVED" | "CANCELED" | "COMPLETED";
  createdAt: string;
  updatedAt: string;
  user: { id: string; name: string; email: string; role: string };
  room: { id: string; name: string };
};

const roleLabels: Record<string, string> = { ADMIN: "管理者", USER: "一般" };

function formatDateTime(instant: string) {
  return `${formatDateKey(toJstDate(instant))} ${toJstTime(instant)}`;
}

export function AdminReservationDetailDialog({
  reservationId,
  onClose,
}: {
  reservationId: string | null;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (reservationId && !dialog.open) dialog.showModal();
    if (!reservationId && dialog.open) dialog.close();
  }, [reservationId]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="reservation-detail-title"
      onClose={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/40"
    >
      {reservationId ? (
        <ReservationDetailBody key={reservationId} reservationId={reservationId} onClose={() => ref.current?.close()} />
      ) : null}
    </dialog>
  );
}

function ReservationDetailBody({ reservationId, onClose }: { reservationId: string; onClose: () => void }) {
  const [detail, setDetail] = useState<ReservationDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    requestJson<{ reservation: ReservationDetail }>("GET", `/api/admin/reservations/${reservationId}`).then((result) => {
      if (cancelled) return;
      if (result.ok) setDetail(result.data.reservation);
      else setError(result.message);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [reservationId]);

  return (
    <div className="p-6">
      <div className="flex items-center justify-between">
        <h2 id="reservation-detail-title" className="text-base font-bold text-slate-900">予約詳細</h2>
        <button type="button" onClick={onClose} className="text-xs font-semibold text-slate-400 hover:text-slate-700">
          閉じる
        </button>
      </div>

      {loading ? <p className="mt-6 text-xs text-slate-400">読み込み中...</p> : null}
      <ErrorMessage message={error} />

      {detail ? (
        <dl className="mt-5 space-y-3 text-xs">
          <div className="flex justify-between gap-4">
            <dt className="text-slate-400">状態</dt>
            <dd>
              <span className={`inline-flex rounded-full px-2 py-0.5 font-semibold ${reservationStatusClasses[detail.status]}`}>
                {reservationStatusLabels[detail.status]}
              </span>
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-400">会議室</dt>
            <dd className="font-semibold text-slate-800">{detail.room.name}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-400">利用日時</dt>
            <dd className="text-right font-semibold text-slate-800">
              {formatDateTime(detail.startAt)} – {toJstTime(detail.endAt)}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-400">ユーザー</dt>
            <dd className="text-right">
              <p className="font-semibold text-slate-800">{detail.user.name}（{roleLabels[detail.user.role] ?? detail.user.role}）</p>
              <p className="text-[11px] text-slate-400">{detail.user.email}</p>
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-400">作成日時</dt>
            <dd className="text-slate-600">{formatDateTime(detail.createdAt)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-400">更新日時</dt>
            <dd className="text-slate-600">{formatDateTime(detail.updatedAt)}</dd>
          </div>
        </dl>
      ) : null}
    </div>
  );
}
