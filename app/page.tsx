import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { UserRole } from "@/app/generated/prisma/client";
import { SESSION_COOKIE_NAME, getSessionUser } from "@/src/lib/auth/session";

// 入口。未ログインはログイン画面、ログイン済みはロールに応じた画面へ振り分ける。
async function RootRedirect(): Promise<never> {
  const user = await getSessionUser((await cookies()).get(SESSION_COOKIE_NAME)?.value);
  if (!user) redirect("/login");
  redirect(user.role === UserRole.ADMIN ? "/admin/availability" : "/reservations");
}

export default function Home() {
  return (
    <Suspense fallback={null}>
      <RootRedirect />
    </Suspense>
  );
}
