"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ErrorMessage } from "@/src/components/ui/error-message";
import { SubmitButton } from "@/src/components/ui/submit-button";
import { TextField } from "@/src/components/ui/text-field";
import { requestJson } from "@/src/lib/client/request-json";

export function ProfileForm({ initialName, initialEmail }: { initialName: string; initialEmail: string }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [currentPassword, setCurrentPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const emailChanged = email.trim().toLowerCase() !== initialEmail.toLowerCase();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const body = emailChanged
      ? { name, email, currentPassword }
      : { name, email: initialEmail };
    const result = await requestJson("PATCH", "/api/users/me", body);
    if (result.ok) {
      router.push("/account");
      router.refresh();
      return;
    }
    setError(result.message);
    setPending(false);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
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
      {emailChanged && (
        <TextField
          id="currentPassword"
          name="currentPassword"
          type="password"
          label="現在のパスワード"
          hint="メールアドレスを変更するには、本人確認のため現在のパスワードが必要です。"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          required
        />
      )}
      <ErrorMessage message={error} />
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Link
          href="/account"
          className="inline-flex h-9 items-center justify-center rounded-md border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          キャンセル
        </Link>
        <SubmitButton
          pending={pending}
          pendingLabel="保存中..."
          disabled={name.trim() === "" || email.trim() === "" || (emailChanged && currentPassword === "")}
          className="sm:w-auto sm:px-6"
        >
          保存する
        </SubmitButton>
      </div>
    </form>
  );
}
