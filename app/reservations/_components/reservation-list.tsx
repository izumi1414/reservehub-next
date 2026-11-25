"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/src/components/ui/confirm-dialog";
import { formatDateKey, toJstDate, toJstTime } from "@/src/lib/availability/time";
import { requestJson } from "@/src/lib/client/request-json";

type Item = {
  id: string;
  roomName: string;
  startAt: string;
  endAt: string;
  status: "RESERVED" | "CANCELED" | "COMPLETED";
  cancelable: boolean;
};

const statusLabels: Record<Item["status"], { label: string; className: string }> = {
  RESERVED: { label: "予約中", className: "bg-blue-50 text-blue-700" },
  CANCELED: { label: "キャンセル済", className: "bg-slate-100 text-slate-500" },
  COMPLETED: { label: "利用完了", className: "bg-emerald-50 text-emerald-700" },
};

export function ReservationList({ reservations }: { reservations: Item[] }) {
  const router = useRouter();
  const [target, setTarget] = useState<Item | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function closeDialog() {
    setTarget(null);
    setError(null);
  }

  async function cancelTarget() {
    if (!target) return;
    setPending(true);
    setError(null);
    const result = await requestJson("PATCH", `/api/reservations/${target.id}/cancel`);
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    closeDialog();
    router.refresh();
  }

  if (reservations.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
        <p className="text-sm font-bold text-slate-700">予約はまだありません</p>
        <Link href="/reservations" className="mt-4 inline-block text-xs font-semibold text-blue-600 hover:underline">
          予約画面へ
        </Link>
      </div>
    );
  }

  return (
    <>
      <ul className="space-y-3">
        {reservations.map((item) => {
          const status = statusLabels[item.status];
          return (
            <li
              key={item.id}
              className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm md:flex-row md:items-center md:justify-between"
            >
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-800">{item.roomName}</p>
                <p className="text-xs text-slate-600">
                  {formatDateKey(toJstDate(item.startAt))} {toJstTime(item.startAt)} 〜 {toJstTime(item.endAt)}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${status.className}`}>{status.label}</span>
                {item.cancelable && (
                  <button
                    type="button"
                    onClick={() => setTarget(item)}
                    className="h-9 rounded-lg border border-red-200 px-4 text-xs font-bold text-red-600 hover:bg-red-50"
                  >
                    キャンセル
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={target !== null}
        title="この予約をキャンセルしますか？"
        message={target ? `${target.roomName} ${formatDateKey(toJstDate(target.startAt))} ${toJstTime(target.startAt)}〜${toJstTime(target.endAt)} の予約をキャンセルします。` : ""}
        confirmLabel="キャンセルする"
        pendingLabel="処理中..."
        pending={pending}
        error={error}
        onConfirm={cancelTarget}
        onCancel={closeDialog}
      />
    </>
  );
}
