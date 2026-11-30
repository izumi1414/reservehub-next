"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ConfirmDialog } from "@/src/components/ui/confirm-dialog";
import { requestJson } from "@/src/lib/client/request-json";
import { formatDateKey, toJstDate } from "@/src/lib/availability/time";

type Role = "USER" | "ADMIN";
type RoleFilter = "ALL" | Role;

export type UserRow = {
  id: string;
  name: string;
  email: string;
  role: Role;
  isInitialAdmin: boolean;
  createdAt: string;
};

const roleLabels: Record<Role, string> = { USER: "一般ユーザー", ADMIN: "管理者" };

export function UserList({
  users,
  currentUserId,
  adminCount,
}: {
  users: UserRow[];
  currentUserId: string;
  adminCount: number;
}) {
  const router = useRouter();
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [target, setTarget] = useState<UserRow | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const visibleUsers = useMemo(
    () => (roleFilter === "ALL" ? users : users.filter((user) => user.role === roleFilter)),
    [users, roleFilter],
  );

  function close() {
    setTarget(null);
    setError(null);
  }

  function nextRole(user: UserRow): Role {
    return user.role === "ADMIN" ? "USER" : "ADMIN";
  }

  // 初期管理者・自分自身の降格・最後の管理者の降格はサーバー側でも拒否されるため、ボタンを無効化する。
  function canChange(user: UserRow) {
    if (user.isInitialAdmin) {
      return false;
    }
    if (user.role === "ADMIN") {
      return user.id !== currentUserId && adminCount > 1;
    }
    return true;
  }

  async function confirm() {
    if (!target) return;
    const role = nextRole(target);
    setPending(true);
    setError(null);
    const result = await requestJson("PATCH", `/api/admin/users/${target.id}/role`, { role });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setNotice(`${target.name} さんの権限を「${roleLabels[role]}」に変更しました。`);
    close();
    router.refresh();
  }

  const isDemotion = target?.role === "ADMIN";

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex items-center gap-2 text-xs font-medium text-slate-500">
          権限
          <select
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value as RoleFilter)}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-700"
          >
            <option value="ALL">すべて</option>
            <option value="ADMIN">管理者</option>
            <option value="USER">一般ユーザー</option>
          </select>
        </label>
        {notice && (
          <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
            {notice}
          </p>
        )}
      </div>

      <div className="admin-card overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-xs">
          <thead className="border-b border-slate-200 text-[11px] text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">氏名</th>
              <th className="px-4 py-3 font-medium">メール</th>
              <th className="px-4 py-3 font-medium">権限</th>
              <th className="px-4 py-3 font-medium">登録日</th>
              <th className="px-4 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visibleUsers.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                  該当するユーザーはいません。
                </td>
              </tr>
            )}
            {visibleUsers.map((user) => {
              const isSelf = user.id === currentUserId;
              const enabled = canChange(user);
              return (
                <tr key={user.id}>
                  <td className="px-4 py-3 font-semibold text-slate-800">
                    {user.name}
                    {isSelf && <span className="ml-2 text-[10px] text-slate-400">（自分）</span>}
                    {user.isInitialAdmin && <span className="ml-2 text-[10px] text-slate-400">（初期管理者）</span>}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{user.email}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        user.role === "ADMIN" ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {roleLabels[user.role]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{formatDateKey(toJstDate(user.createdAt))}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={!enabled}
                      onClick={() => {
                        setNotice(null);
                        setTarget(user);
                      }}
                      title={enabled ? undefined : user.isInitialAdmin ? "初期管理者の権限は変更できません" : "この管理者の権限は変更できません"}
                      className="inline-flex h-8 items-center justify-center rounded-md border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {user.role === "ADMIN" ? "一般ユーザーに変更" : "管理者権限を付与"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {target && (
        <ConfirmDialog
          open
          title={isDemotion ? "一般ユーザーへの変更" : "管理者権限の付与"}
          message={
            isDemotion
              ? `${target.name} さんを一般ユーザーに変更します。管理画面にアクセスできなくなります。`
              : `${target.name} さんに管理者権限を付与します。`
          }
          confirmLabel={isDemotion ? "一般ユーザーに変更する" : "管理者権限を付与する"}
          pendingLabel="処理中..."
          pending={pending}
          error={error}
          destructive={isDemotion}
          onConfirm={confirm}
          onCancel={close}
        />
      )}
    </>
  );
}
