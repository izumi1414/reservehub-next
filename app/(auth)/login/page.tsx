import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthTitle } from "../_components/auth-ui";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "ログイン | ReserveHub" };

async function RegisteredNotice({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { registered } = await searchParams;
  if (registered !== "1") return null;
  return (
    <p role="status" className="mt-4 rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">
      会員登録が完了しました。ログインしてください。
    </p>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <>
      <AuthTitle>ログイン</AuthTitle>
      <Suspense>
        <RegisteredNotice searchParams={searchParams} />
      </Suspense>
      <LoginForm />
    </>
  );
}
