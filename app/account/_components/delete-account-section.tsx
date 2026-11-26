"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/src/components/ui/confirm-dialog";
import { requestJson } from "@/src/lib/client/request-json";

export function DeleteAccountSection() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setPending(true);
    setError(null);
    const result = await requestJson("DELETE", "/api/users/me");
    if (result.ok) {
      router.push("/login");
      router.refresh();
      return;
    }
    setError(result.message);
    setPending(false);
  }

  return (
    <section className="rounded-xl border border-red-200 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-red-700">アカウントの削除</h2>
      <p className="mt-1 text-xs text-slate-500">
        削除すると、このアカウントではログインできなくなります。今後の予約がある場合は削除できません。
      </p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 inline-flex h-9 items-center justify-center rounded-md border border-red-200 bg-white px-4 text-xs font-semibold text-red-600 hover:bg-red-50"
      >
        アカウントを削除
      </button>

      <ConfirmDialog
        open={open}
        title="アカウントを削除しますか？"
        message="この操作は取り消せません。削除後はログアウトされます。"
        confirmLabel="削除する"
        pendingLabel="削除中..."
        pending={pending}
        error={error}
        destructive
        onConfirm={handleDelete}
        onCancel={() => {
          setOpen(false);
          setError(null);
        }}
      />
    </section>
  );
}
