import Link from "next/link";
import { Icon } from "@/src/components/ui/icon";
import { requireAdminPage } from "@/src/lib/auth/page";
import { listRooms } from "@/src/lib/rooms/service";
import { RoomList } from "../_components/room-list";

export default async function AdminRoomsPage() {
  await requireAdminPage();
  const rooms = await listRooms({ includeInactive: true });
  const activeCount = rooms.filter((room) => room.isActive).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">会議室管理</h1>
          <p className="mt-1 text-xs text-slate-400">会議室の登録・編集・利用状態を管理します。</p>
        </div>
        <Link
          href="/admin/rooms/new"
          className="inline-flex h-9 items-center justify-center gap-2 self-start rounded-md bg-blue-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
        >
          <Icon name="plus" className="h-4 w-4" />
          新規会議室を追加
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="admin-card px-5 py-4">
          <p className="text-[11px] font-medium text-slate-400">登録会議室</p>
          <p className="mt-1 text-xl font-bold text-slate-800">{rooms.length}<span className="ml-1 text-xs font-medium text-slate-400">室</span></p>
        </div>
        <div className="admin-card px-5 py-4">
          <p className="text-[11px] font-medium text-slate-400">利用可能</p>
          <p className="mt-1 text-xl font-bold text-emerald-600">{activeCount}<span className="ml-1 text-xs font-medium text-slate-400">室</span></p>
        </div>
        <div className="admin-card col-span-2 px-5 py-4 lg:col-span-1">
          <p className="text-[11px] font-medium text-slate-400">利用停止中</p>
          <p className="mt-1 text-xl font-bold text-amber-600">{rooms.length - activeCount}<span className="ml-1 text-xs font-medium text-slate-400">室</span></p>
        </div>
      </div>

      <RoomList rooms={rooms} />
    </div>
  );
}
