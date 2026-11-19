import type { Metadata } from "next";
import { AdminHeader } from "./_components/admin-header";

export const metadata: Metadata = { title: "管理者 | ReserveHub" };

// 認可はレイアウトではなく、各ページのデータ取得直前（requireAdminPage）で行う。
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#f4f6f9] text-slate-800">
      <AdminHeader />
      <main className="min-w-0 px-4 py-6 md:ml-56 md:px-7 md:py-8">
        <div className="mx-auto max-w-[1180px]">{children}</div>
      </main>
    </div>
  );
}
