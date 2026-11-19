"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/src/components/ui/confirm-dialog";
import { Icon } from "@/src/components/ui/icon";
import { requestJson } from "@/src/lib/client/request-json";

type Action = "toggle" | "delete";

export function RoomActions({ room }: { room: { id: string; name: string; isActive: boolean } }) {
  const router = useRouter();
  const [action, setAction] = useState<Action | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    setAction(null);
    setError(null);
  }

  async function confirm() {
    setPending(true);
    setError(null);
    const result =
      action === "delete"
        ? await requestJson("DELETE", `/api/rooms/${room.id}`)
        : await requestJson("PATCH", `/api/rooms/${room.id}/status`, { isActive: !room.isActive });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    const deleted = action === "delete";
    close();
    if (deleted) {
      router.push("/admin/rooms");
    }
    router.refresh();
  }

  const buttonClass = "inline-flex h-9 items-center justify-center gap-2 rounded-md border px-3 text-xs font-semibold";

  return (
    <>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setAction("toggle")}
          className={`${buttonClass} border-slate-200 text-slate-600 hover:bg-slate-50`}
        >
          <Icon name={room.isActive ? "pause" : "play"} className="h-4 w-4" />
          {room.isActive ? "利用停止にする" : "利用を再開する"}
        </button>
        <button
          type="button"
          onClick={() => setAction("delete")}
          className={`${buttonClass} border-red-200 text-red-600 hover:bg-red-50`}
        >
          <Icon name="trash" className="h-4 w-4" />
          削除する
        </button>
      </div>
      <ConfirmDialog
        open={action === "toggle"}
        title={room.isActive ? "利用停止の確認" : "利用再開の確認"}
        message={
          room.isActive
            ? `「${room.name}」を利用停止にします。停止中は新規予約できません。`
            : `「${room.name}」の利用を再開します。`
        }
        confirmLabel={room.isActive ? "利用停止にする" : "利用を再開する"}
        pendingLabel="処理中..."
        pending={pending}
        error={error}
        onConfirm={confirm}
        onCancel={close}
      />
      <ConfirmDialog
        open={action === "delete"}
        title="会議室の削除"
        message={`「${room.name}」を削除します。予約が存在する場合は削除できません。`}
        confirmLabel="削除する"
        pendingLabel="削除中..."
        pending={pending}
        error={error}
        destructive
        onConfirm={confirm}
        onCancel={close}
      />
    </>
  );
}
