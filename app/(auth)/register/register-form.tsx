"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ErrorMessage } from "@/src/components/ui/error-message";
import { SubmitButton } from "@/src/components/ui/submit-button";
import { TextField } from "@/src/components/ui/text-field";
import { postJson } from "../_components/post-json";

export function RegisterForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await postJson("/api/auth/signup", { name, email, password });
    if (result.ok) {
      router.push("/login?registered=1");
      return;
    }
    setError(result.message);
    setPending(false);
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
      <TextField
        id="name"
        name="name"
        type="text"
        label="氏名"
        autoComplete="name"
        maxLength={100}
        value={name}
        onChange={(event) => setName(event.target.value)}
        required
      />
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
        hint="8文字以上で、英大文字・英小文字・数字を含めてください。"
        autoComplete="new-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        required
      />
      <ErrorMessage message={error} />
      <SubmitButton
        pending={pending}
        pendingLabel="登録中..."
        disabled={name.trim() === "" || email.trim() === "" || password === ""}
      >
        会員登録
      </SubmitButton>
      <Link
        href="/login"
        className="text-center text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900"
      >
        ログインはこちら
      </Link>
    </form>
  );
}
