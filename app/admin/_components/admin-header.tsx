"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Icon, type IconName } from "@/src/components/ui/icon";
import { requestJson } from "@/src/lib/client/request-json";

const menu: { label: string; icon: IconName; href?: string }[] = [
  { label: "ダッシュボード", icon: "chart" },
  { label: "予約枠管理", icon: "calendar", href: "/admin/availability" },
  { label: "予約一覧", icon: "calendar", href: "/admin/reservations" },
  { label: "会議室管理", icon: "room", href: "/admin/rooms" },
  { label: "ユーザー管理", icon: "users", href: "/admin/users" },
  { label: "設定", icon: "settings" },
];

export function AdminHeader() {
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
        <Link href="/admin/availability" className="flex h-16 items-center gap-2 border-b border-slate-200 px-5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
            <Icon name="calendar" className="h-[18px] w-[18px]" />
          </span>
          <span className="text-[15px] font-bold tracking-tight text-slate-900">ReserveHub</span>
        </Link>

        <nav aria-label="管理者メニュー" className="flex-1 space-y-1 px-3 py-4">
          {menu.map((item) => item.href ? (
            <Link
              key={item.label}
              href={item.href}
              aria-current={pathname.startsWith(item.href) ? "page" : undefined}
              className={`flex h-10 items-center gap-3 rounded-lg px-3 text-xs font-semibold ${
                pathname.startsWith(item.href)
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
              }`}
            >
              <Icon name={item.icon} className="h-[18px] w-[18px]" />
              {item.label}
            </Link>
          ) : (
            <span
              key={item.label}
              aria-disabled="true"
              className="flex h-10 items-center gap-3 rounded-lg px-3 text-xs font-medium text-slate-500"
            >
              <Icon name={item.icon} className="h-[18px] w-[18px]" />
              {item.label}
            </span>
          ))}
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

      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 md:ml-56 md:px-6">
        <Link href="/admin/availability" className="flex items-center gap-2 md:hidden">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
            <Icon name="calendar" className="h-[18px] w-[18px]" />
          </span>
          <span className="text-sm font-bold text-slate-900">ReserveHub</span>
        </Link>
        <div className="hidden items-center gap-1.5 text-xs md:flex">
          <span className="text-slate-400">管理画面</span>
          <Icon name="chevron" className="h-3.5 w-3.5 text-slate-300" />
          <span className="font-semibold text-slate-700">
            {pathname.startsWith("/account/password")
              ? "パスワード変更"
              : pathname.startsWith("/account/edit")
                ? "アカウント編集"
                : pathname.startsWith("/account")
                  ? "アカウント情報"
                : pathname.startsWith("/admin/availability")
              ? "予約枠管理"
              : pathname.startsWith("/admin/reservations")
                ? "予約一覧"
              : pathname.startsWith("/admin/users")
              ? "ユーザー管理"
                : "会議室管理"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/account"
            aria-label="アカウント情報"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-blue-600 transition-colors hover:bg-blue-100"
          >
            <Icon name="user" className="h-4 w-4" />
          </Link>
          <div className="hidden text-right sm:block">
            <p className="text-xs font-semibold text-slate-700">管理者</p>
            <p className="text-[10px] text-slate-400">Administrator</p>
          </div>
          <button
            type="button"
            onClick={logout}
            disabled={pending}
            className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-50 hover:text-slate-700 md:hidden disabled:opacity-50"
            aria-label="ログアウト"
          >
            <Icon name="logout" className="h-4 w-4" />
          </button>
        </div>
      </header>
      <nav aria-label="モバイル管理メニュー" className="sticky top-16 z-20 flex border-b border-slate-200 bg-white px-3 md:hidden">
        <Link
          href="/admin/availability"
          className={`flex h-11 items-center px-3 text-xs font-semibold ${pathname.startsWith("/admin/availability") ? "border-b-2 border-blue-600 text-blue-700" : "text-slate-500"}`}
        >
          予約枠
        </Link>
        <Link
          href="/admin/rooms"
          className={`flex h-11 items-center px-3 text-xs font-semibold ${pathname.startsWith("/admin/rooms") ? "border-b-2 border-blue-600 text-blue-700" : "text-slate-500"}`}
        >
          会議室
        </Link>
        <Link
          href="/admin/reservations"
          className={`flex h-11 items-center px-3 text-xs font-semibold ${pathname.startsWith("/admin/reservations") ? "border-b-2 border-blue-600 text-blue-700" : "text-slate-500"}`}
        >
          予約一覧
        </Link>
        <Link
          href="/admin/users"
          className={`flex h-11 items-center px-3 text-xs font-semibold ${pathname.startsWith("/admin/users") ? "border-b-2 border-blue-600 text-blue-700" : "text-slate-500"}`}
        >
          ユーザー
        </Link>
      </nav>
    </>
  );
}
