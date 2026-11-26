import { requireAdminPage } from "@/src/lib/auth/page";
import { listUsers } from "@/src/lib/users/service";
import { UserList } from "../_components/user-list";

export default async function AdminUsersPage() {
  const currentUser = await requireAdminPage();
  const users = await listUsers({});
  const adminCount = users.filter((user) => user.role === "ADMIN").length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">ユーザー管理</h1>
        <p className="mt-1 text-xs text-slate-400">ユーザーの管理者権限を付与・変更します。</p>
      </div>

      <UserList users={users} currentUserId={currentUser.id.toString()} adminCount={adminCount} />
    </div>
  );
}
