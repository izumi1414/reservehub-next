"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { requestJson } from "@/src/lib/client/request-json";

type Props = {
  roomId: string;
  startAt: string;
  endAt: string;
  backHref: string;
};

export function ReservationConfirmForm({ roomId, startAt, endAt, backHref }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setPending(true);
    setError(null);
    const result = await requestJson<{ reservation: { id: string | number } }>("POST", "/api/reservations", {
      roomId: Number(roomId),
      startAt,
      endAt,
    });
    if (!result.ok) {
      setError(result.message);
      setPending(false);
      return;
    }
    // 以前表示したカレンダーのキャッシュを破棄し、戻った際に新しい予約が反映されるようにする
    router.refresh();
    // 完了画面で戻るボタンを押しても再送信されないよう置き換える
    router.replace(`/reservations/complete?id=${result.data.reservation.id}`);
  }

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </p>
      )}
      <div className="flex items-center justify-between gap-3">
        <Link
          href={backHref}
          className="flex h-10 items-center rounded-lg border border-slate-200 px-5 text-xs font-bold text-slate-600 hover:bg-slate-50"
        >
          枠選択に戻る
        </Link>
        <button
          type="button"
          onClick={submit}
          disabled={pending}
          className="h-10 rounded-lg bg-blue-600 px-5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {pending ? "予約中..." : "予約を確定する"}
        </button>
      </div>
    </div>
  );
}
