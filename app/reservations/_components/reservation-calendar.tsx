"use client";

import { useRouter } from "next/navigation";
import { useState, type PointerEvent as ReactPointerEvent } from "react";
import { Icon } from "@/src/components/ui/icon";
import { addDays, formatDateKey, toJstInstant, weekDays } from "@/src/lib/availability/time";

type Room = { id: string; name: string };
type Span = { id: string; startAt: string; endAt: string };
type Reservation = { id: string; startAt: string; endAt: string };
type SlotState = "open" | "reserved" | "closed";
type Selection = { date: string; from: number; to: number };
type DragState = { date: string; anchor: number };

const SLOT_MINUTES = 30;
const SLOT_MS = SLOT_MINUTES * 60 * 1000;
const SLOTS_PER_DAY = 48;
const SLOT_HEIGHT = 16;
// 1回の予約は最大8時間（サーバー側の上限と同じ）
const MAX_SLOTS = 16;

type Props = {
  rooms: Room[];
  roomId: string;
  weekStart: string;
  today: string;
  availabilities: Span[];
  reservations: Reservation[];
};

function slotStartMs(date: string, index: number) {
  return Date.parse(toJstInstant(date, "00:00")) + index * SLOT_MS;
}

function minuteLabel(index: number) {
  const minute = index * SLOT_MINUTES;
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

// anchorからtargetまで、予約可能な枠が途切れない範囲だけを選択する
function extendRange(states: SlotState[], anchor: number, target: number): [number, number] {
  const step = target >= anchor ? 1 : -1;
  let last = anchor;
  for (let i = anchor + step; step * (target - i) >= 0 && Math.abs(i - anchor) < MAX_SLOTS; i += step) {
    if (states[i] !== "open") break;
    last = i;
  }
  return [Math.min(anchor, last), Math.max(anchor, last)];
}

export function ReservationCalendar({
  rooms,
  roomId,
  weekStart,
  today,
  availabilities,
  reservations,
}: Props) {
  const router = useRouter();
  const [drag, setDrag] = useState<DragState | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const days = weekDays(weekStart);
  const availabilityRanges = availabilities.map((item) => [Date.parse(item.startAt), Date.parse(item.endAt)] as const);
  const reservationRanges = reservations.map((item) => [Date.parse(item.startAt), Date.parse(item.endAt)] as const);

  function slotStates(date: string): SlotState[] {
    // 予約締切は利用日の前日23:59（JST）のため、当日以前は予約不可
    const isBookableDate = date > today;
    return Array.from({ length: SLOTS_PER_DAY }, (_, index) => {
      const start = slotStartMs(date, index);
      const end = start + SLOT_MS;
      if (!availabilityRanges.some(([from, to]) => from <= start && end <= to)) return "closed";
      if (reservationRanges.some(([from, to]) => from < end && to > start)) return "reserved";
      return isBookableDate ? "open" : "closed";
    });
  }

  function indexFromPointer(event: ReactPointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientY - bounds.top) / bounds.height;
    return Math.min(SLOTS_PER_DAY - 1, Math.max(0, Math.floor(ratio * SLOTS_PER_DAY)));
  }

  function moveWeek(daysToMove: number) {
    router.push(`/reservations?room=${roomId}&week=${addDays(weekStart, daysToMove)}`);
  }

  function changeRoom(nextRoomId: string) {
    router.push(`/reservations?room=${nextRoomId}&week=${weekStart}`);
  }

  function beginSelection(date: string, event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const index = indexFromPointer(event);
    if (slotStates(date)[index] !== "open") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ date, anchor: index });
    setSelection({ date, from: index, to: index });
  }

  function updateSelection(date: string, event: ReactPointerEvent<HTMLDivElement>) {
    if (!drag || drag.date !== date) return;
    const [from, to] = extendRange(slotStates(date), drag.anchor, indexFromPointer(event));
    setSelection({ date, from, to });
  }

  // 枠を確定したら予約内容の確認画面へ進む
  function finishSelection() {
    if (!drag) return;
    setDrag(null);
    if (!selection) return;
    const startAt = new Date(slotStartMs(selection.date, selection.from)).toISOString();
    const endAt = new Date(slotStartMs(selection.date, selection.to + 1)).toISOString();
    router.push(`/reservations/confirm?${new URLSearchParams({ room: roomId, startAt, endAt })}`);
  }

  const selectedRoomName = rooms.find((room) => room.id === roomId)?.name ?? "";

  return (
    <div className="mx-auto max-w-[1180px] space-y-5 px-4 py-6 md:px-7 md:py-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="flex items-center gap-3 text-xl font-bold tracking-tight text-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Icon name="calendar" className="h-5 w-5" />
            </span>
            予約枠を選択
          </h1>
          <p className="mt-1 text-xs text-slate-400">空いている時間帯をドラッグして選択すると、予約内容の確認に進みます（30分単位・最大8時間）。</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <label htmlFor="reservation-room" className="font-semibold text-slate-500">会議室</label>
          <select
            id="reservation-room"
            value={roomId}
            onChange={(event) => changeRoom(event.target.value)}
            className="h-9 min-w-44 rounded-lg border border-slate-200 bg-white px-3 font-medium text-slate-700 shadow-sm"
          >
            {rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
          </select>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => moveWeek(-7)} aria-label="前の週" className="h-9 w-10 rounded-lg border border-slate-200 text-xl text-slate-500 hover:bg-slate-50">‹</button>
            <p className="min-w-64 text-center text-sm font-bold text-slate-800">{formatDateKey(weekStart)} 〜 {formatDateKey(addDays(weekStart, 6))}</p>
            <button type="button" onClick={() => moveWeek(7)} aria-label="次の週" className="h-9 w-10 rounded-lg border border-slate-200 text-xl text-slate-500 hover:bg-slate-50">›</button>
            <button type="button" onClick={() => router.push(`/reservations?room=${roomId}`)} className="ml-2 h-9 rounded-lg border border-slate-200 px-4 text-xs font-bold text-slate-600 hover:bg-slate-50">今週</button>
          </div>
          <p className="text-xs font-semibold text-slate-500">{selectedRoomName}</p>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[760px]">
            <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-slate-200 bg-slate-50">
              <div className="flex items-center justify-center border-r border-slate-200 text-[10px] font-bold text-slate-400">JST</div>
              {days.map((date, index) => (
                <div key={date} className={`border-r border-slate-200 px-2 py-3 text-center last:border-r-0 ${index === 5 ? "bg-blue-50/70" : index === 6 ? "bg-rose-50/60" : ""}`}>
                  <p className={`text-xs font-bold ${index === 5 ? "text-blue-600" : index === 6 ? "text-rose-500" : "text-slate-700"}`}>{formatDateKey(date)}</p>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))]">
              <div className="relative border-r border-slate-200 bg-white" style={{ height: SLOTS_PER_DAY * SLOT_HEIGHT }}>
                {Array.from({ length: 25 }, (_, hour) => (
                  <span
                    key={hour}
                    className="absolute right-2 text-[11px] font-medium text-slate-500"
                    style={{ top: hour * 2 * SLOT_HEIGHT, transform: hour === 0 ? "none" : hour === 24 ? "translateY(-100%)" : "translateY(-50%)" }}
                  >
                    {String(hour).padStart(2, "0")}:00
                  </span>
                ))}
              </div>
              {days.map((date) => {
                const states = slotStates(date);
                const daySelection = selection?.date === date ? selection : null;
                return (
                  <div
                    key={date}
                    className="relative touch-none select-none border-r border-slate-200 last:border-r-0"
                    style={{ height: SLOTS_PER_DAY * SLOT_HEIGHT }}
                    onPointerDown={(event) => beginSelection(date, event)}
                    onPointerMove={(event) => updateSelection(date, event)}
                    onPointerUp={finishSelection}
                    onPointerCancel={finishSelection}
                  >
                    {states.map((state, index) => {
                      const isSelected = daySelection !== null && index >= daySelection.from && index <= daySelection.to;
                      const color = isSelected
                        ? "bg-blue-500"
                        : state === "open"
                          ? "bg-white"
                          : state === "reserved"
                            ? "bg-violet-200"
                            : "bg-slate-100";
                      return (
                        <div
                          key={index}
                          className={`${color} ${index % 2 === 1 ? "border-b border-slate-200" : "border-b border-slate-100"}`}
                          style={{ height: SLOT_HEIGHT }}
                        />
                      );
                    })}
                    {daySelection && (
                      <div
                        className="pointer-events-none absolute inset-x-1 z-10 flex items-center justify-center rounded-md border border-blue-600 bg-blue-500/20 text-[10px] font-bold text-blue-900"
                        style={{ top: daySelection.from * SLOT_HEIGHT, height: (daySelection.to - daySelection.from + 1) * SLOT_HEIGHT }}
                      >
                        {minuteLabel(daySelection.from)}–{minuteLabel(daySelection.to + 1)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-5 py-3">
          <div className="flex flex-wrap items-center gap-5 text-[10px] text-slate-600">
            <span className="flex items-center gap-2"><i className="h-3 w-5 rounded-sm border border-slate-300 bg-white" />予約可能</span>
            <span className="flex items-center gap-2"><i className="h-3 w-5 rounded-sm bg-violet-200" />予約済み</span>
            <span className="flex items-center gap-2"><i className="h-3 w-5 rounded-sm bg-slate-100" />受付時間外・予約締切後</span>
            <span className="flex items-center gap-2"><i className="h-3 w-5 rounded-sm bg-blue-500" />選択中</span>
          </div>
          <p className="flex items-center gap-2 text-[10px] text-slate-500"><Icon name="info" className="h-4 w-4" />予約は利用日の前日23:59まで可能です。</p>
        </div>
      </section>

    </div>
  );
}
