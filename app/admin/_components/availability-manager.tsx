"use client";

import { useRouter } from "next/navigation";
import { useState, type PointerEvent as ReactPointerEvent } from "react";
import { ConfirmDialog } from "@/src/components/ui/confirm-dialog";
import { Icon } from "@/src/components/ui/icon";
import { requestJson } from "@/src/lib/client/request-json";
import {
  addDays,
  formatDateKey,
  toJstDate,
  toJstInstant,
  toJstTime,
  weekDays,
} from "@/src/lib/availability/time";
import { AvailabilityEditor, type AvailabilityEditorItem } from "./availability-editor";

type Room = { id: string; name: string; isActive: boolean };
type Reservation = { id: string; startAt: string; endAt: string; status: string };
type CalendarSelection = {
  mode: "create" | "stop";
  availability?: AvailabilityEditorItem;
  date: string;
  anchorMinute: number;
  startMinute: number;
  endMinute: number;
  minMinute?: number;
  maxMinute?: number;
};

const START_MINUTE = 0;
const END_MINUTE = 24 * 60;
const SLOT_MINUTES = 30;
const GRID_HEIGHT = 720;

type Props = {
  rooms: Room[];
  roomId: string;
  weekStart: string;
  availabilities: AvailabilityEditorItem[];
  reservations: Reservation[];
};

function timeToMinute(value: string) {
  const [hour, minute] = toJstTime(value).split(":").map(Number);
  return hour * 60 + minute;
}

function rangeEndMinute(startAt: string, endAt: string) {
  const endMinute = timeToMinute(endAt);
  return endMinute === 0 && toJstDate(endAt) !== toJstDate(startAt) ? END_MINUTE : endMinute;
}

function minuteLabel(minute: number) {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

export function AvailabilityManager({
  rooms,
  roomId,
  weekStart,
  availabilities,
  reservations,
}: Props) {
  const router = useRouter();
  const [editor, setEditor] = useState<"batch" | AvailabilityEditorItem | null>(null);
  const [selection, setSelection] = useState<CalendarSelection | null>(null);
  const [dragging, setDragging] = useState(false);
  const [stopPending, setStopPending] = useState(false);
  const [stopError, setStopError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AvailabilityEditorItem | null>(null);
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

  function slotFromPointer(event: ReactPointerEvent<HTMLDivElement>, start: number, duration: number) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(0.9999, (event.clientY - bounds.top) / bounds.height));
    return start + Math.floor((ratio * duration) / SLOT_MINUTES) * SLOT_MINUTES;
  }

  function beginSelection(event: ReactPointerEvent<HTMLDivElement>, availability: AvailabilityEditorItem) {
    if (!selectedRoom?.isActive || event.button !== 0) return;
    event.stopPropagation();
    const start = timeToMinute(availability.startAt);
    const end = rangeEndMinute(availability.startAt, availability.endAt);
    const minute = slotFromPointer(event, start, end - start);
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    setStopError(null);
    setSelection({ mode: "stop", availability, date: toJstDate(availability.startAt), anchorMinute: minute, startMinute: minute, endMinute: minute + SLOT_MINUTES });
  }

  function beginCreateSelection(event: ReactPointerEvent<HTMLDivElement>, date: string) {
    if (!selectedRoom?.isActive || event.button !== 0 || event.target !== event.currentTarget) return;
    const minute = slotFromPointer(event, START_MINUTE, END_MINUTE - START_MINUTE);
    const busyRanges = [
      ...availabilities
        .filter((item) => toJstDate(item.startAt) === date)
        .map((item) => ({
          start: timeToMinute(item.startAt),
          end: rangeEndMinute(item.startAt, item.endAt),
        })),
      ...reservations
        .filter((item) => item.status !== "CANCELED" && toJstDate(item.startAt) === date)
        .map((item) => ({
          start: timeToMinute(item.startAt),
          end: rangeEndMinute(item.startAt, item.endAt),
        })),
    ];
    if (busyRanges.some((range) => minute >= range.start && minute < range.end)) return;

    const minMinute = Math.max(START_MINUTE, ...busyRanges.filter((range) => range.end <= minute).map((range) => range.end));
    const maxMinute = Math.min(END_MINUTE, ...busyRanges.filter((range) => range.start > minute).map((range) => range.start));
    const firstSlot = Math.ceil(minMinute / SLOT_MINUTES) * SLOT_MINUTES;
    const lastSlot = Math.floor(maxMinute / SLOT_MINUTES) * SLOT_MINUTES;
    const anchorMinute = Math.floor(minute / SLOT_MINUTES) * SLOT_MINUTES;
    if (anchorMinute < firstSlot || anchorMinute + SLOT_MINUTES > lastSlot) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    setStopError(null);
    setSelection({ mode: "create", date, anchorMinute, startMinute: anchorMinute, endMinute: anchorMinute + SLOT_MINUTES, minMinute: firstSlot, maxMinute: lastSlot });
  }

  function updateSelection(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragging || !selection) return;
    const start = selection.mode === "create" ? START_MINUTE : timeToMinute(selection.availability!.startAt);
    const duration = selection.mode === "create"
      ? END_MINUTE - START_MINUTE
      : rangeEndMinute(selection.availability!.startAt, selection.availability!.endAt) - start;
    const minute = slotFromPointer(event, start, duration);
    const minMinute = selection.minMinute ?? start;
    const maxMinute = selection.maxMinute ?? start + duration;
    setSelection((current) => current ? {
      ...current,
      startMinute: Math.max(minMinute, Math.min(current.anchorMinute, minute)),
      endMinute: Math.min(maxMinute, Math.max(current.anchorMinute, minute) + SLOT_MINUTES),
    } : null);
  }

  function finishSelection(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    event.stopPropagation();
    event.currentTarget.releasePointerCapture(event.pointerId);
    setDragging(false);
  }

  async function confirmSelection() {
    if (!selection) return;
    setStopPending(true);
    const range = {
      startAt: toJstInstant(selection.date, minuteLabel(selection.startMinute)),
      endAt: toJstInstant(selection.date, minuteLabel(selection.endMinute)),
    };
    const result = selection.mode === "create"
      ? await requestJson("POST", `/api/rooms/${roomId}/availability/batch`, { availabilities: [range] })
      : await requestJson("POST", `/api/availabilities/${selection.availability!.id}/stop`, range);
    if (!result.ok) {
      setStopError(result.message);
      setStopPending(false);
      return;
    }
    setStopPending(false);
    setSelection(null);
    router.refresh();
  }

  // 予約中・利用完了の予約が重なる枠は変更・削除できない（サーバー側でも拒否される）。
  function hasReservation(availability: AvailabilityEditorItem) {
    const start = Date.parse(availability.startAt);
    const end = Date.parse(availability.endAt);
    return reservations.some((item) => Date.parse(item.startAt) < end && Date.parse(item.endAt) > start);
  }

  function closeDeleteDialog() {
    setDeleteTarget(null);
    setDeleteError(null);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeletePending(true);
    setDeleteError(null);
    const result = await requestJson("DELETE", `/api/availabilities/${deleteTarget.id}`);
    setDeletePending(false);
    if (!result.ok) {
      setDeleteError(result.message);
      return;
    }
    closeDeleteDialog();
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="flex items-center gap-3 text-xl font-bold tracking-tight text-slate-900"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><Icon name="calendar" className="h-5 w-5" /></span>予約枠管理</h1>
          <p className="mt-1 text-xs text-slate-400">予約の受付時間や、受付を停止する時間帯を設定できます。</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <label htmlFor="availability-room" className="font-semibold text-slate-500">会議室</label>
          <select id="availability-room" value={roomId} onChange={(event) => changeRoom(event.target.value)} className="h-9 min-w-44 rounded-lg border border-slate-200 bg-white px-3 font-medium text-slate-700 shadow-sm">
            {rooms.map((room) => <option key={room.id} value={room.id}>{room.name}{room.isActive ? "" : "（利用停止中）"}</option>)}
          </select>
        </div>
      </div>

      {!selectedRoom?.isActive && <div className="flex gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800"><Icon name="info" className="h-4 w-4 shrink-0" />利用停止中の会議室には、新しい時間帯を追加できません。</div>}

      <div className="flex border-b border-slate-200">
        <span className="-mb-px inline-flex h-11 items-center gap-2 border-b-2 border-blue-600 px-5 text-xs font-bold text-blue-600"><Icon name="calendar" className="h-4 w-4" />カレンダーで編集</span>
        <button type="button" onClick={() => setEditor("batch")} disabled={!selectedRoom?.isActive} className="inline-flex h-11 items-center gap-2 px-5 text-xs font-semibold text-slate-500 hover:text-blue-600 disabled:text-slate-300"><Icon name="edit" className="h-4 w-4" />一週間を設定</button>
      </div>

      <section className="admin-card overflow-hidden">
        <div className="admin-card-heading flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => moveWeek(-7)} aria-label="前の週" className="h-9 w-10 rounded-lg border border-slate-200 text-xl text-slate-500 hover:bg-slate-50">‹</button>
            <p className="min-w-64 text-center text-sm font-bold text-slate-800">{formatDateKey(weekStart)} 〜 {formatDateKey(addDays(weekStart, 6))}</p>
            <button type="button" onClick={() => moveWeek(7)} aria-label="次の週" className="h-9 w-10 rounded-lg border border-slate-200 text-xl text-slate-500 hover:bg-slate-50">›</button>
            <button type="button" onClick={() => router.push(`/admin/availability?room=${roomId}`)} className="ml-2 h-9 rounded-lg border border-slate-200 px-4 text-xs font-bold text-slate-600 hover:bg-slate-50">今週</button>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setEditor("batch")} disabled={!selectedRoom?.isActive} className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:text-slate-300"><Icon name="settings" className="mr-2 inline h-4 w-4" />受付時間を一括設定</button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[1060px]">
            <div className="grid grid-cols-[76px_repeat(7,minmax(0,1fr))] border-b border-slate-200 bg-slate-50">
              <div className="flex items-center justify-center border-r border-slate-200 text-[10px] font-bold text-slate-400">JST</div>
              {days.map((date, index) => (
                <div key={date} className={`border-r border-slate-200 px-2 py-3 text-center last:border-r-0 ${index === 5 ? "bg-blue-50/70" : index === 6 ? "bg-rose-50/60" : ""}`}>
                  <p className={`text-xs font-bold ${index === 5 ? "text-blue-600" : index === 6 ? "text-rose-500" : "text-slate-700"}`}>{formatDateKey(date)}</p>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-[76px_repeat(7,minmax(0,1fr))]">
              <div className="relative border-r border-slate-200 bg-white" style={{ height: GRID_HEIGHT }}>
                {Array.from({ length: 25 }, (_, hour) => <span key={hour} className="absolute right-2 text-[11px] font-medium text-slate-500" style={{ top: `${hour * 100 / 24}%`, transform: hour === 0 ? "none" : hour === 24 ? "translateY(-100%)" : "translateY(-50%)" }}>{String(hour).padStart(2, "0")}:00</span>)}
              </div>
              {days.map((date) => {
                const dayAvailabilities = availabilities.filter((item) => toJstDate(item.startAt) === date);
                const dayReservations = reservations.filter((item) => toJstDate(item.startAt) === date);
                return <div key={date} className="relative border-r border-slate-200 bg-white last:border-r-0" style={{ height: GRID_HEIGHT, backgroundImage: "repeating-linear-gradient(to bottom, transparent 0 14px, #e9eef5 14px 15px, transparent 15px 29px, #d9e0ea 29px 30px)" }} onPointerDown={(event) => beginCreateSelection(event, date)} onPointerMove={updateSelection} onPointerUp={finishSelection} onPointerCancel={() => setDragging(false)}>
                  {selection?.mode === "create" && selection.date === date && <div className="pointer-events-none absolute z-10 flex items-center justify-center rounded-md border border-dashed border-blue-500 bg-blue-200/75 text-[10px] font-bold text-blue-800" style={{ top: `${selection.startMinute / END_MINUTE * 100}%`, height: `${(selection.endMinute - selection.startMinute) / END_MINUTE * 100}%`, left: 4, right: 4 }}>新規枠 {minuteLabel(selection.startMinute)}–{minuteLabel(selection.endMinute)}</div>}
                  {dayAvailabilities.map((availability) => {
                    const start = Math.max(START_MINUTE, timeToMinute(availability.startAt));
                    const end = Math.min(END_MINUTE, rangeEndMinute(availability.startAt, availability.endAt));
                    const selectionActive = selection?.mode === "stop" && selection.availability?.id === availability.id;
                    return <div key={availability.id} className="absolute left-1 right-1 touch-none select-none overflow-hidden rounded-lg border border-blue-300 bg-blue-100/90 text-center text-blue-900 shadow-sm" style={{ top: `${(start - START_MINUTE) / (END_MINUTE - START_MINUTE) * 100}%`, height: `${(end - start) / (END_MINUTE - START_MINUTE) * 100}%` }} onPointerDown={(event) => beginSelection(event, availability)} onPointerMove={(event) => { event.stopPropagation(); updateSelection(event); }} onPointerUp={finishSelection} onPointerCancel={(event) => { event.stopPropagation(); setDragging(false); }}>
                      <div className="flex h-full flex-col items-center justify-center px-2 pointer-events-none">
                        <p className="text-xs font-bold">{toJstTime(availability.startAt)} - {toJstTime(availability.endAt)}</p>
                        <p className="mt-1 text-[10px] text-blue-600">受付中</p>
                      </div>
                      {selectionActive && <div className="pointer-events-none absolute inset-x-0 z-10 border-y border-slate-400 bg-slate-500/65 text-white" style={{ top: `${(selection.startMinute - start) / (end - start) * 100}%`, height: `${(selection.endMinute - selection.startMinute) / (end - start) * 100}%` }}><span className="flex h-full items-center justify-center text-[10px] font-bold">停止予定<br />{minuteLabel(selection.startMinute)}–{minuteLabel(selection.endMinute)}</span></div>}
                    </div>;
                  })}
                  {dayReservations.map((reservation) => {
                    const start = Math.max(START_MINUTE, timeToMinute(reservation.startAt));
                    const end = Math.min(END_MINUTE, rangeEndMinute(reservation.startAt, reservation.endAt));
                    return <div key={reservation.id} className="pointer-events-none absolute left-1 right-1 z-20 flex items-center justify-center rounded-md bg-violet-500/80 text-[10px] font-bold text-white" style={{ top: `${(start - START_MINUTE) / (END_MINUTE - START_MINUTE) * 100}%`, height: `${(end - start) / (END_MINUTE - START_MINUTE) * 100}%` }}>予約済み {toJstTime(reservation.startAt)}–{toJstTime(reservation.endAt)}</div>;
                  })}
                </div>;
              })}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-5 py-3">
          <div className="flex items-center gap-5 text-[10px] text-slate-600"><span className="flex items-center gap-2"><i className="h-3 w-5 rounded-sm border border-blue-300 bg-blue-100" />受付中（予約可能）</span><span className="flex items-center gap-2"><i className="h-3 w-5 rounded-sm bg-slate-500" />受付停止</span><span className="flex items-center gap-2"><i className="h-3 w-5 rounded-sm bg-slate-200" />受付時間外</span></div>
          <p className="flex items-center gap-2 text-[10px] text-slate-500"><Icon name="info" className="h-4 w-4" />受付中の時間帯をドラッグすると、選択範囲を停止できます。</p>
        </div>
      </section>

      <section className="admin-card overflow-hidden">
        <div className="admin-card-heading">
          <h2 className="text-sm font-bold text-slate-800">この週の予約枠</h2>
          <p className="mt-1 text-xs text-slate-400">予約が入っている枠は変更・削除できません。</p>
        </div>
        {availabilities.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-slate-400">この週に登録された予約枠はありません。</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {availabilities.map((availability) => {
              const locked = hasReservation(availability);
              const lockedTitle = locked ? "予約が入っているため変更・削除できません" : undefined;
              return (
                <li key={availability.id} className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs font-semibold text-slate-800">
                    {formatDateKey(toJstDate(availability.startAt))} {toJstTime(availability.startAt)} – {toJstTime(availability.endAt)}
                    {locked && <span className="ml-2 rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700">予約あり</span>}
                  </p>
                  <div className="flex gap-2">
                    <button type="button" disabled={locked} title={lockedTitle} onClick={() => setEditor(availability)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"><Icon name="edit" className="h-3.5 w-3.5" />変更</button>
                    <button type="button" disabled={locked} title={lockedTitle} onClick={() => { setDeleteError(null); setDeleteTarget(availability); }} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-red-200 px-3 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"><Icon name="trash" className="h-3.5 w-3.5" />削除</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ConfirmDialog open={deleteTarget !== null} title="予約枠を削除しますか？" message={deleteTarget ? `${formatDateKey(toJstDate(deleteTarget.startAt))} ${toJstTime(deleteTarget.startAt)}〜${toJstTime(deleteTarget.endAt)} の予約枠を削除します。` : ""} confirmLabel="削除する" pendingLabel="削除中..." pending={deletePending} error={deleteError} destructive onConfirm={confirmDelete} onCancel={closeDeleteDialog} />
      {editor && <AvailabilityEditor mode={editor === "batch" ? "batch" : "edit"} roomId={roomId} weekStart={weekStart} availability={editor === "batch" ? undefined : editor} onClose={() => setEditor(null)} />}
      <ConfirmDialog open={selection !== null && !dragging} title={selection?.mode === "create" ? "予約枠を作成しますか？" : "受付時間を停止しますか？"} message={selection ? `${formatDateKey(selection.date)} ${minuteLabel(selection.startMinute)}〜${minuteLabel(selection.endMinute)} ${selection.mode === "create" ? "の予約枠を作成します。" : "の受付を停止します。予約可能時間が前後に分割されます。"}` : ""} confirmLabel={selection?.mode === "create" ? "作成する" : "停止する"} pendingLabel={selection?.mode === "create" ? "作成中..." : "停止中..."} pending={stopPending} error={stopError} destructive={selection?.mode === "stop"} onConfirm={confirmSelection} onCancel={() => { setSelection(null); setStopError(null); }} />
    </div>
  );
}
