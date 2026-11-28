"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ErrorMessage } from "@/src/components/ui/error-message";
import { requestJson } from "@/src/lib/client/request-json";
import {
  addDays,
  formatDateKey,
  toJstDate,
  toJstInstant,
  toJstTime,
  weekDays,
} from "@/src/lib/availability/time";

export type AvailabilityEditorItem = {
  id: string;
  startAt: string;
  endAt: string;
};

type Props = {
  mode: "batch" | "edit";
  roomId: string;
  weekStart: string;
  availability?: AvailabilityEditorItem;
  onClose: () => void;
};

type DayInput = {
  date: string;
  enabled: boolean;
  start: string;
  end: string;
};

export function AvailabilityEditor({ mode, roomId, weekStart, availability, onClose }: Props) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [days, setDays] = useState<DayInput[]>(() =>
    weekDays(weekStart).map((date, index) => ({
      date,
      enabled: index < 5,
      start: "09:00",
      end: "18:00",
    })),
  );
  const [date, setDate] = useState(() => availability ? toJstDate(availability.startAt) : weekStart);
  const [start, setStart] = useState(() => availability ? toJstTime(availability.startAt) : "09:00");
  const [end, setEnd] = useState(() => availability ? toJstTime(availability.endAt) : "18:00");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
  }, []);

  function updateDay(index: number, change: Partial<DayInput>) {
    setDays((current) =>
      current.map((day, dayIndex) => dayIndex === index ? { ...day, ...change } : day),
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const result = mode === "batch"
      ? await requestJson("POST", `/api/rooms/${roomId}/availability/batch`, {
          availabilities: days
            .filter((day) => day.enabled)
            .map((day) => ({
              startAt: toJstInstant(day.date, day.start),
              endAt: toJstInstant(day.date, day.end),
            })),
        })
      : await requestJson("PATCH", `/api/availabilities/${availability?.id}`, {
          startAt: toJstInstant(date, start),
          // 終了が24:00の枠は「00:00」と表示されるため、翌日として扱う。
          endAt: toJstInstant(end === "00:00" && start !== "00:00" ? addDays(date, 1) : date, end),
        });

    if (result.ok) {
      dialogRef.current?.close();
      onClose();
      router.refresh();
      return;
    }
    setError(result.message);
    setPending(false);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="availability-editor-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onClose();
      }}
      className="m-auto max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/40"
    >
      <form onSubmit={submit}>
        <div className="border-b border-slate-100 px-6 py-5">
          <p className="text-[11px] font-semibold text-blue-600">AVAILABILITY</p>
          <h2 id="availability-editor-title" className="mt-1 text-lg font-bold">
            {mode === "batch" ? "1週間分の予約枠を設定" : "予約枠を変更"}
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            時刻は日本時間（JST）で入力します。
          </p>
        </div>

        <div className="space-y-4 px-6 py-5">
          {mode === "batch" ? (
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <div className="grid grid-cols-[1fr_96px_96px] gap-2 bg-slate-50 px-3 py-2 text-[10px] font-semibold text-slate-500">
                <span>利用日</span>
                <span>開始</span>
                <span>終了</span>
              </div>
              {days.map((day, index) => (
                <label
                  key={day.date}
                  className="grid grid-cols-[1fr_96px_96px] items-center gap-2 border-t border-slate-100 px-3 py-2.5"
                >
                  <span className="flex min-w-0 items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={day.enabled}
                      onChange={(event) => updateDay(index, { enabled: event.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 accent-blue-600"
                    />
                    <span className="truncate font-medium text-slate-700">{formatDateKey(day.date)}</span>
                  </span>
                  <input
                    type="time"
                    step={1800}
                    value={day.start}
                    onChange={(event) => updateDay(index, { start: event.target.value })}
                    disabled={!day.enabled}
                    aria-label={`${formatDateKey(day.date)}開始時刻`}
                    className="h-9 rounded-md border border-slate-200 px-2 text-xs disabled:bg-slate-50 disabled:text-slate-300"
                  />
                  <input
                    type="time"
                    step={1800}
                    value={day.end}
                    onChange={(event) => updateDay(index, { end: event.target.value })}
                    disabled={!day.enabled}
                    aria-label={`${formatDateKey(day.date)}終了時刻`}
                    className="h-9 rounded-md border border-slate-200 px-2 text-xs disabled:bg-slate-50 disabled:text-slate-300"
                  />
                </label>
              ))}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="text-xs font-semibold text-slate-600">
                日付
                <input
                  type="date"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  required
                  className="mt-2 h-10 w-full rounded-md border border-slate-200 px-3 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-semibold text-slate-600">
                開始時刻
                <input
                  type="time"
                  step={1800}
                  value={start}
                  onChange={(event) => setStart(event.target.value)}
                  required
                  className="mt-2 h-10 w-full rounded-md border border-slate-200 px-3 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-semibold text-slate-600">
                終了時刻
                <input
                  type="time"
                  step={1800}
                  value={end}
                  onChange={(event) => setEnd(event.target.value)}
                  required
                  className="mt-2 h-10 w-full rounded-md border border-slate-200 px-3 text-sm font-normal"
                />
              </label>
            </div>
          )}
          <ErrorMessage message={error} />
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="h-9 rounded-md border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 disabled:opacity-50"
          >
            キャンセル
          </button>
          <button
            type="submit"
            disabled={pending || (mode === "batch" && !days.some((day) => day.enabled))}
            className="h-9 rounded-md bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-blue-300"
          >
            {pending ? "保存中..." : mode === "batch" ? "一括登録する" : "変更を保存"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
