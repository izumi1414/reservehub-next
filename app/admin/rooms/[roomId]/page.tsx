import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/src/components/ui/icon";
import { requireAdminPage } from "@/src/lib/auth/page";
import { findRoom } from "@/src/lib/rooms/service";
import { tryParseRoomId } from "@/src/lib/rooms/validation";
import { RoomActions } from "../../_components/room-actions";
import { RoomStatusBadge } from "../../_components/room-status-badge";

const dateFormatter = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  dateStyle: "medium",
  timeStyle: "short",
});

export default async function RoomDetailPage({ params }: PageProps<"/admin/rooms/[roomId]">) {
  await requireAdminPage();
  const roomId = tryParseRoomId((await params).roomId);
  if (roomId === null) notFound();
  const room = await findRoom(roomId);
  if (!room) notFound();

  return (
    <div className="space-y-5">
      <Link href="/admin/rooms" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800">
        <Icon name="arrow-left" className="h-4 w-4" />
        会議室一覧に戻る
      </Link>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">{room.name}</h1>
            <RoomStatusBadge isActive={room.isActive} />
          </div>
          <p className="mt-1 text-xs text-slate-400">会議室の基本情報と利用状態を確認します。</p>
        </div>
        <Link
          href={`/admin/rooms/${room.id}/edit`}
          className="inline-flex h-9 items-center justify-center gap-2 self-start rounded-md bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
        >
          <Icon name="edit" className="h-4 w-4" />
          情報を変更
        </Link>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="admin-card overflow-hidden">
          <div className="admin-card-heading">
            <h2 className="text-sm font-bold text-slate-800">基本情報</h2>
          </div>
          <dl className="divide-y divide-slate-100 px-5">
            <div className="grid gap-1 py-4 sm:grid-cols-[120px_1fr]">
              <dt className="text-xs text-slate-400">会議室名</dt>
              <dd className="text-sm font-semibold text-slate-800">{room.name}</dd>
            </div>
            <div className="grid gap-1 py-4 sm:grid-cols-[120px_1fr]">
              <dt className="text-xs text-slate-400">説明</dt>
              <dd className="whitespace-pre-wrap text-xs leading-5 text-slate-600">{room.description || "説明なし"}</dd>
            </div>
            <div className="grid gap-1 py-4 sm:grid-cols-[120px_1fr]">
              <dt className="text-xs text-slate-400">定員</dt>
              <dd className="text-sm font-semibold text-slate-800">{room.capacity}名</dd>
            </div>
            <div className="grid gap-1 py-4 sm:grid-cols-[120px_1fr]">
              <dt className="text-xs text-slate-400">登録日時</dt>
              <dd className="text-xs text-slate-600">{dateFormatter.format(room.createdAt)}</dd>
            </div>
            <div className="grid gap-1 py-4 sm:grid-cols-[120px_1fr]">
              <dt className="text-xs text-slate-400">更新日時</dt>
              <dd className="text-xs text-slate-600">{dateFormatter.format(room.updatedAt)}</dd>
            </div>
          </dl>
        </section>

        <aside className="admin-card h-fit overflow-hidden">
          <div className="admin-card-heading flex items-center gap-2">
            <Icon name="info" className="h-4 w-4 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-800">利用状態の管理</h2>
          </div>
          <div className="p-5">
            <RoomStatusBadge isActive={room.isActive} />
            <p className="mt-2 text-xs leading-5 text-slate-400">
              {room.isActive ? "予約対象として利用できます。" : "現在は新規予約を受け付けていません。"}
            </p>
            <div className="mt-4 border-t border-slate-100 pt-4">
              <RoomActions room={{ id: room.id, name: room.name, isActive: room.isActive }} />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
