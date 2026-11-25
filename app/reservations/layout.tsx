import type { Metadata } from "next";
import { Suspense } from "react";
import { UserHeader } from "./_components/user-header";
import { UserSidebar } from "./_components/user-sidebar";

export const metadata: Metadata = { title: "予約 | ReserveHub" };

// 認可は各ページのデータ取得直前（requireUserPage）で行う。
export default function ReservationsLayout({ children }: { children: React.ReactNode }) {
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
      <main className="min-w-0 md:ml-56">
        <Suspense fallback={null}>{children}</Suspense>
      </main>
    </div>
  );
}
