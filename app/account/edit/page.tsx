import { requireUserPage } from "@/src/lib/auth/page";
import { ProfileForm } from "../_components/profile-form";

// C-04
export default async function AccountEditPage() {
  const user = await requireUserPage();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">アカウント情報の変更</h1>
        <p className="mt-1 text-xs text-slate-500">氏名とメールアドレスを変更できます。</p>
      </div>
      <ProfileForm key={`${user.name}:${user.email}`} initialName={user.name} initialEmail={user.email} />
    </div>
  );
}
