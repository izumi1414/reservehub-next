import { requireUserPage } from "@/src/lib/auth/page";
import { PasswordForm } from "../_components/password-form";

// C-05
export default async function AccountPasswordPage() {
  await requireUserPage();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">パスワード変更</h1>
        <p className="mt-1 text-xs text-slate-500">
          変更すると、この端末以外のログインは無効になります。
        </p>
      </div>
      <PasswordForm />
    </div>
  );
}
