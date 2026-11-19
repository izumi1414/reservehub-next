"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/src/components/ui/confirm-dialog";
import { Icon } from "@/src/components/ui/icon";
import { requestJson } from "@/src/lib/client/request-json";
import {
  addDays,
  formatDateKey,
  toJstDate,
  toJstTime,
  weekDays,
} from "@/src/lib/availability/time";
import { AvailabilityEditor, type AvailabilityEditorItem } from "./availability-editor";

type Room = { id: string; name: string; isActive: boolean };
type Reservation = { id: string; startAt: string; endAt: string; status: string };

type Props = {
  rooms: Room[];
  roomId: string;
  weekStart: string;
  availabilities: AvailabilityEditorItem[];
  reservations: Reservation[];
};

export function AvailabilityManager({
  rooms,
  roomId,
  weekStart,
  availabilities,
  reservations,
}: Props) {
  const router = useRouter();
  const [editor, setEditor] = useState<"batch" | AvailabilityEditorItem | null>(null);
  const [deleting, setDeleting] = useState<AvailabilityEditorItem | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const days = weekDays(weekStart);
  const selectedRoom = rooms.find((room) => room.id === roomId);

  function moveWeek(daysToMove: number) {
    router.push(`/admin/availability?room=${roomId}&week=${addDays(weekStart, daysToMove)}`);
  }

  function changeRoom(nextRoomId: string) {
    router.push(`/admin/availability?room=${nextRoomId}&week=${weekStart}`);
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeletePending(true);
    setDeleteError(null);
    const result = await requestJson("DELETE", `/api/availabilities/${deleting.id}`);
    if (!result.ok) {
      setDeleteError(result.message);
      setDeletePending(false);
      return;
    }
    setDeleting(null);
    setDeletePending(false);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">予約枠管理</h1>
          <p className="mt-1 text-xs text-slate-400">会議室ごとの1週間分の利用可能時間を設定します。</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="sr-only" htmlFor="availability-room">会議室</label>
          <select
            id="availability-room"
            value={roomId}
            onChange={(event) => changeRoom(event.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600"
          >
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name}{room.isActive ? "" : "（利用停止中）"}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!selectedRoom?.isActive}
            onClick={() => setEditor("batch")}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-slate-300"
          >
            <Icon name="plus" className="h-4 w-4" />
            1週間分を設定
          </button>
        </div>
      </div>

      {!selectedRoom?.isActive && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />
          利用停止中の会議室には、新しい利用可能時間を追加できません。
        </div>
      )}

      <section className="admin-card overflow-hidden">
        <div className="admin-card-heading flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => moveWeek(-7)}
              aria-label="前の週"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50"
            >
              ‹
            </button>
            <div className="text-center">
              <p className="text-xs font-semibold text-slate-700">{formatDateKey(weekStart)} 〜 {formatDateKey(addDays(weekStart, 6))}</p>
              <p className="text-[10px] text-slate-400">日本時間（JST）</p>
            </div>
            <button
              type="button"
              onClick={() => moveWeek(7)}
              aria-label="次の週"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50"
            >
              ›
            </button>
          </div>
          <div className="flex items-center gap-3 text-[10px] text-slate-500">
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded bg-blue-500" />予約可能</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded bg-violet-500" />予約済み</span>
            <span>{availabilities.length}件の予約枠</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="grid min-w-[980px] grid-cols-7 divide-x divide-slate-200">
            {days.map((date) => {
              const dayAvailabilities = availabilities.filter((item) => toJstDate(item.startAt) === date);
              const dayReservations = reservations.filter((item) => toJstDate(item.startAt) === date);
              return (
                <div key={date} className="min-h-[370px] bg-white">
                  <div className="border-b border-slate-100 bg-slate-50 px-3 py-3 text-center">
                    <p className="text-xs font-bold text-slate-700">{formatDateKey(date)}</p>
                    <p className="mt-1 text-[10px] text-slate-400">{dayAvailabilities.length}枠</p>
                  </div>
                  <div className="space-y-2 p-2">
                    {dayAvailabilities.length === 0 && dayReservations.length === 0 && (
                      <div className="flex min-h-24 items-center justify-center rounded-md border border-dashed border-slate-200 bg-slate-50/50 text-[10px] text-slate-300">
                        設定なし
                      </div>
                    )}
                    {dayAvailabilities.map((item) => (
                      <div key={item.id} className="rounded-md border border-blue-100 bg-blue-50 p-2">
                        <p className="text-[11px] font-bold text-blue-800">{toJstTime(item.startAt)}〜{toJstTime(item.endAt)}</p>
                        <p className="mt-0.5 text-[9px] text-blue-500">予約可能</p>
                        <div className="mt-2 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditor(item)}
                            aria-label={`${formatDateKey(date)} ${toJstTime(item.startAt)}を変更`}
                            className="flex h-6 flex-1 items-center justify-center gap-1 rounded border border-blue-200 bg-white text-[9px] font-semibold text-blue-700 hover:bg-blue-50"
                          >
                            <Icon name="edit" className="h-3 w-3" />
                            変更
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleting(item);
                            }}
                            aria-label={`${formatDateKey(date)} ${toJstTime(item.startAt)}を削除`}
                            className="flex h-6 w-6 items-center justify-center rounded border border-red-200 bg-white text-red-500 hover:bg-red-50"
                          >
                            <Icon name="trash" className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {dayReservations.map((item) => (
                      <div key={item.id} className="rounded-md border border-violet-100 bg-violet-50 p-2">
                        <p className="text-[11px] font-bold text-violet-800">{toJstTime(item.startAt)}〜{toJstTime(item.endAt)}</p>
                        <p className="mt-0.5 text-[9px] text-violet-500">
                          予約済み・{item.status === "COMPLETED" ? "利用完了" : "予約中"}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {editor && (
        <AvailabilityEditor
          mode={editor === "batch" ? "batch" : "edit"}
          roomId={roomId}
          weekStart={weekStart}
          availability={editor === "batch" ? undefined : editor}
          onClose={() => setEditor(null)}
        />
      )}

      <ConfirmDialog
        open={deleting !== null}
        title="予約枠の削除"
        message={deleting
          ? `${formatDateKey(toJstDate(deleting.startAt))} ${toJstTime(deleting.startAt)}〜${toJstTime(deleting.endAt)} の利用可能時間を削除します。`
          : ""}
        confirmLabel="削除する"
        pendingLabel="削除中..."
        pending={deletePending}
        error={deleteError}
        destructive
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleting(null);
          setDeleteError(null);
        }}
      />
    </div>
  );
}
