"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/src/components/ui/icon";
import { requestJson } from "@/src/lib/client/request-json";

function breadcrumb(pathname: string) {
  if (pathname.startsWith("/account/password")) return ["アカウント情報", "パスワード変更"];
  if (pathname.startsWith("/account/edit")) return ["アカウント情報", "変更"];
  if (pathname.startsWith("/account")) return ["アカウント情報"];
  if (pathname.startsWith("/reservations/list")) return ["予約画面", "予約一覧"];
  if (pathname.startsWith("/reservations/confirm")) return ["予約画面", "予約内容の確認"];
  if (pathname.startsWith("/reservations/complete")) return ["予約画面", "予約完了"];
  return ["予約画面", "予約"];
}

export function UserHeaderBar({ name, email }: { name: string; email: string }) {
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
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 md:px-6">
      <Link href="/reservations" className="flex items-center gap-2 md:hidden">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
          <Icon name="calendar" className="h-[18px] w-[18px]" />
        </span>
        <span className="text-sm font-bold text-slate-900">ReserveHub</span>
      </Link>
      <div className="hidden items-center gap-1.5 text-xs md:flex">
        {breadcrumb(pathname).map((segment, index, segments) => {
          const isLast = index === segments.length - 1;
          return (
            <span key={segment} className="flex items-center gap-1.5">
              {index > 0 && <Icon name="chevron" className="h-3.5 w-3.5 text-slate-300" />}
              <span className={isLast ? "font-semibold text-slate-700" : "text-slate-400"}>{segment}</span>
            </span>
          );
        })}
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
          <p className="text-xs font-semibold text-slate-700">{name}</p>
          <p className="text-[10px] text-slate-400">{email}</p>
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
  );
}
