import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { UserRole } from "../../../app/generated/prisma/client";
import { SESSION_COOKIE_NAME, getSessionUser } from "./session";

// 管理者画面のサーバーコンポーネント用。データ取得の直前に呼び、未ログイン・一般ユーザーを弾く。
export async function requireAdminPage() {
  const user = await getSessionUser((await cookies()).get(SESSION_COOKIE_NAME)?.value);
  if (!user) {
    redirect("/login");
  }
  if (user.role !== UserRole.ADMIN) {
    redirect("/");
  }
  return user;
}
