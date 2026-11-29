import type { Metadata } from "next";
import { Suspense } from "react";
import { UserRole } from "@/app/generated/prisma/client";
import { AdminHeader } from "@/app/admin/_components/admin-header";
import { UserHeader } from "@/app/reservations/_components/user-header";
import { UserSidebar } from "@/app/reservations/_components/user-sidebar";
import { requireUserPage } from "@/src/lib/auth/page";

export const metadata: Metadata = { title: "アカウント | ReserveHub" };

// 管理者と一般ユーザーで既存のヘッダー構成を切り替える。認可は各ページで requireUserPage を呼ぶ。
export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f4f6f9]" />}>
      <AccountFrame>{children}</AccountFrame>
    </Suspense>
  );
}

async function AccountFrame({ children }: { children: React.ReactNode }) {
  const user = await requireUserPage();

  if (user.role === UserRole.ADMIN) {
    return (
      <div className="min-h-screen bg-[#f4f6f9] text-slate-800">
        <Suspense fallback={<div className="h-16 border-b border-slate-200 bg-white md:ml-56" />}>
          <AdminHeader />
        </Suspense>
        <main className="min-w-0 px-4 py-6 md:ml-56 md:px-7 md:py-8">
          <div className="mx-auto max-w-[760px]">{children}</div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f6f9] text-slate-800">
      <div className="min-w-0 md:ml-56">
        <Suspense fallback={<div className="h-16 border-b border-slate-200 bg-white" />}>
          <UserHeader />
        </Suspense>
      </div>
      <Suspense fallback={<div className="h-12 border-b border-slate-200 bg-white md:h-screen md:w-56" />}>
        <UserSidebar />
      </Suspense>
      <main className="min-w-0 px-4 py-6 md:ml-56 md:px-7 md:py-8">
        <div className="mx-auto max-w-[760px]">{children}</div>
      </main>
    </div>
  );
}
