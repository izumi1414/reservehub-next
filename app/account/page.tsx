import Link from "next/link";
import { UserRole } from "@/app/generated/prisma/client";
import { requireUserPage } from "@/src/lib/auth/page";
import { getOwnProfile } from "@/src/lib/users/service";
import { DeleteAccountSection } from "./_components/delete-account-section";

// C-03
export default async function AccountPage() {
  const user = await requireUserPage();
  const profile = await getOwnProfile(user.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">アカウント情報</h1>
        <p className="mt-1 text-xs text-slate-500">登録済みの情報を確認できます。</p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <dl className="divide-y divide-slate-100 text-sm">
          <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center">
            <dt className="w-40 text-xs font-semibold text-slate-500">氏名</dt>
            <dd className="text-slate-800">{user.name}</dd>
          </div>
          <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center">
            <dt className="w-40 text-xs font-semibold text-slate-500">メールアドレス</dt>
            <dd className="break-all text-slate-800">{user.email}</dd>
          </div>
          <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center">
            <dt className="w-40 text-xs font-semibold text-slate-500">権限</dt>
            <dd className="text-slate-800">{user.role === UserRole.ADMIN ? "管理者" : "一般ユーザー"}</dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Link
            href="/account/edit"
            className="inline-flex h-9 items-center justify-center rounded-md border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            氏名・メールアドレスを変更
          </Link>
          <Link
            href="/account/password"
            className="inline-flex h-9 items-center justify-center rounded-md border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            パスワードを変更
          </Link>
        </div>
      </section>

      {!profile.isInitialAdmin && <DeleteAccountSection />}
    </div>
  );
}
