"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Icon, type IconName } from "@/src/components/ui/icon";
import { requestJson } from "@/src/lib/client/request-json";

const menu: { label: string; icon: IconName; href: string; isActive: (pathname: string) => boolean }[] = [
  {
    label: "予約",
    icon: "calendar",
    href: "/reservations",
    isActive: (pathname) => !pathname.startsWith("/reservations/list"),
  },
  {
    label: "予約一覧",
    icon: "chart",
    href: "/reservations/list",
    isActive: (pathname) => pathname.startsWith("/reservations/list"),
  },
];

export function UserSidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, setPending] = useState(false);

  async function logout() {
    setPending(true);
    const result = await requestJson("POST", "/api/auth/logout");
    if (result.ok) {
      router.push("/login");
      router.refresh();
    } else {
      setPending(false);
    }
  }

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-56 flex-col border-r border-slate-200 bg-white md:flex">
        <Link href="/reservations" className="flex h-16 items-center gap-2 border-b border-slate-200 px-5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
            <Icon name="calendar" className="h-[18px] w-[18px]" />
          </span>
          <span className="text-[15px] font-bold tracking-tight text-slate-900">ReserveHub</span>
        </Link>

        <nav aria-label="メニュー" className="flex-1 space-y-1 px-3 py-4">
          {menu.map((item) => {
            const active = item.isActive(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-10 items-center gap-3 rounded-lg px-3 text-xs font-semibold ${
                  active ? "bg-blue-50 text-blue-700" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                }`}
              >
                <Icon name={item.icon} className="h-[18px] w-[18px]" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3">
          <button
            type="button"
            onClick={logout}
            disabled={pending}
            className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-800 disabled:opacity-50"
          >
            <Icon name="logout" className="h-[18px] w-[18px]" />
            {pending ? "ログアウト中..." : "ログアウト"}
          </button>
        </div>
      </aside>

      <nav aria-label="モバイルメニュー" className="sticky top-16 z-20 flex border-b border-slate-200 bg-white px-3 md:hidden">
        {menu.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`flex h-11 items-center px-3 text-xs font-semibold ${
              item.isActive(pathname) ? "border-b-2 border-blue-600 text-blue-700" : "text-slate-500"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
