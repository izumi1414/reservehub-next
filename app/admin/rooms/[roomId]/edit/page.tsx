import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/src/components/ui/icon";
import { requireAdminPage } from "@/src/lib/auth/page";
import { findRoom } from "@/src/lib/rooms/service";
import { tryParseRoomId } from "@/src/lib/rooms/validation";
import { RoomActions } from "../../../_components/room-actions";
import { RoomForm } from "../../../_components/room-form";
import { RoomStatusBadge } from "../../../_components/room-status-badge";

export default async function EditRoomPage({ params }: PageProps<"/admin/rooms/[roomId]/edit">) {
  await requireAdminPage();
  const roomId = tryParseRoomId((await params).roomId);
  if (roomId === null) notFound();
  const room = await findRoom(roomId);
  if (!room) notFound();

  return (
    <div className="max-w-5xl space-y-5">
      <Link href={`/admin/rooms/${room.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800">
        <Icon name="arrow-left" className="h-4 w-4" />
        会議室詳細に戻る
      </Link>
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">会議室情報の変更</h1>
          <RoomStatusBadge isActive={room.isActive} />
        </div>
        <p className="mt-1 text-xs text-slate-400">{room.name} の情報と利用状態を管理します。</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="admin-card overflow-hidden">
          <div className="admin-card-heading">
            <h2 className="text-sm font-bold text-slate-800">基本情報</h2>
          </div>
          <div className="p-6">
            <RoomForm room={{ id: room.id, name: room.name, description: room.description, capacity: room.capacity }} />
          </div>
        </section>

        <aside className="admin-card h-fit overflow-hidden">
          <div className="admin-card-heading">
            <h2 className="text-sm font-bold text-slate-800">利用状態・削除</h2>
          </div>
          <div className="p-5">
            <p className="text-xs leading-5 text-slate-400">予約が存在する会議室は利用停止・削除できません。</p>
            <div className="mt-4 border-t border-slate-100 pt-4">
              <RoomActions room={{ id: room.id, name: room.name, isActive: room.isActive }} />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
