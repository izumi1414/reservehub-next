"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ErrorMessage } from "@/src/components/ui/error-message";
import { SubmitButton } from "@/src/components/ui/submit-button";
import { TextField } from "@/src/components/ui/text-field";
import { postJson } from "../_components/post-json";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await postJson("/api/auth/login", { email, password });
    if (result.ok) {
      router.push("/reservations");
      router.refresh();
      return;
    }
    setError(result.message);
    setPending(false);
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
      <TextField
        id="email"
        name="email"
        type="email"
        label="メールアドレス"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        required
      />
      <TextField
        id="password"
        name="password"
        type="password"
        label="パスワード"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        required
      />
      <ErrorMessage message={error} />
      <SubmitButton
        pending={pending}
        pendingLabel="ログイン中..."
        disabled={email.trim() === "" || password === ""}
      >
        ログイン
      </SubmitButton>
      <Link
        href="/register"
        className="text-center text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900"
      >
        会員登録はこちら
      </Link>
    </form>
  );
}
