"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/src/components/ui/icon";
import { RoomStatusBadge } from "./room-status-badge";

type Room = {
  id: string;
  name: string;
  description: string;
  capacity: number;
  isActive: boolean;
};

export function RoomList({ rooms }: { rooms: Room[] }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const filtered = useMemo(() => rooms.filter((room) => {
    const keyword = query.trim().toLowerCase();
    const matchesKeyword =
      !keyword ||
      room.name.toLowerCase().includes(keyword) ||
      room.description.toLowerCase().includes(keyword);
    const matchesStatus =
      status === "all" ||
      (status === "active" ? room.isActive : !room.isActive);
    return matchesKeyword && matchesStatus;
  }), [query, rooms, status]);

  return (
    <section className="admin-card overflow-hidden">
      <div className="admin-card-heading flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-sm font-bold text-slate-800">会議室一覧</h2>
          <p className="mt-1 text-xs text-slate-400">登録済み会議室の情報と利用状態を確認できます</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="会議室名・説明で検索"
              placeholder="会議室名・説明で検索"
              className="h-9 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-xs outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:w-60"
            />
          </div>
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            aria-label="利用状態"
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-600 outline-none focus:border-blue-500"
          >
            <option value="all">すべての状態</option>
            <option value="active">利用可能</option>
            <option value="inactive">利用停止中</option>
          </select>
        </div>
      </div>

      {rooms.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 text-blue-600">
            <Icon name="room" className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-semibold text-slate-700">会議室が登録されていません</p>
          <p className="mt-1 text-xs text-slate-400">新規登録から最初の会議室を追加してください。</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="text-sm font-semibold text-slate-700">検索条件に一致する会議室がありません</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setStatus("all");
            }}
            className="mt-3 text-xs font-semibold text-blue-600 hover:text-blue-800"
          >
            条件をクリア
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
              <tr>
                <th scope="col" className="px-5 py-3">会議室名</th>
                <th scope="col" className="px-5 py-3">説明</th>
                <th scope="col" className="px-5 py-3">定員</th>
                <th scope="col" className="px-5 py-3">利用状態</th>
                <th scope="col" className="px-5 py-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((room) => (
                <tr key={room.id} className="text-xs text-slate-600 transition-colors hover:bg-slate-50/80">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-600">
                        <Icon name="room" className="h-4 w-4" />
                      </span>
                      <span className="text-sm font-semibold text-slate-800">{room.name}</span>
                    </div>
                  </td>
                  <td className="max-w-80 truncate px-5 py-4 text-slate-500">{room.description || "説明なし"}</td>
                  <td className="px-5 py-4 font-medium">{room.capacity}名</td>
                  <td className="px-5 py-4"><RoomStatusBadge isActive={room.isActive} /></td>
                  <td className="px-5 py-4 text-right">
                    <Link
                      href={`/admin/rooms/${room.id}`}
                      className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-800"
                    >
                      詳細
                      <Icon name="chevron" className="h-3.5 w-3.5" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-[11px] text-slate-400">
        <span>{filtered.length} / {rooms.length} 件</span>
        <div className="flex items-center gap-1">
          <button type="button" disabled className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-300" aria-label="前のページ">‹</button>
          <span className="flex h-7 w-7 items-center justify-center rounded bg-blue-600 font-semibold text-white">1</span>
          <button type="button" disabled className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-300" aria-label="次のページ">›</button>
        </div>
      </div>
    </section>
  );
}
