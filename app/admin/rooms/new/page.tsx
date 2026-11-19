import Link from "next/link";
import { Icon } from "@/src/components/ui/icon";
import { requireAdminPage } from "@/src/lib/auth/page";
import { RoomForm } from "../../_components/room-form";

export default async function NewRoomPage() {
  await requireAdminPage();

  return (
    <div className="max-w-3xl space-y-5">
      <Link href="/admin/rooms" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800">
        <Icon name="arrow-left" className="h-4 w-4" />
        会議室一覧に戻る
      </Link>
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">新規会議室の登録</h1>
        <p className="mt-1 text-xs text-slate-400">会議室名・説明・定員を入力してください。</p>
      </div>
      <section className="admin-card overflow-hidden">
        <div className="admin-card-heading">
          <h2 className="text-sm font-bold text-slate-800">基本情報</h2>
        </div>
        <div className="p-6">
          <RoomForm />
        </div>
      </section>
    </div>
  );
}
