import { requireUserPage } from "@/src/lib/auth/page";
import { UserHeaderBar } from "./user-header-bar";

// ログインユーザー情報はサーバーで取得する（未ログインはログイン画面へ）。
export async function UserHeader() {
  const user = await requireUserPage();
  return <UserHeaderBar name={user.name} email={user.email} />;
}
