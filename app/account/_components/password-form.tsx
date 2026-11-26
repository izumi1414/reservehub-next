"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ErrorMessage } from "@/src/components/ui/error-message";
import { SubmitButton } from "@/src/components/ui/submit-button";
import { TextField } from "@/src/components/ui/text-field";
import { requestJson } from "@/src/lib/client/request-json";

export function PasswordForm() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);

  const mismatch = confirmPassword !== "" && newPassword !== confirmPassword;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(false);
    if (newPassword !== confirmPassword) {
      setError("新しいパスワードが一致しません。");
      return;
    }
    setPending(true);
    const result = await requestJson("PATCH", "/api/users/me/password", { currentPassword, newPassword });
    setPending(false);
    if (result.ok) {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess(true);
      return;
    }
    setError(result.message);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <TextField
        id="currentPassword"
        name="currentPassword"
        type="password"
        label="現在のパスワード"
        autoComplete="current-password"
        value={currentPassword}
        onChange={(event) => setCurrentPassword(event.target.value)}
        required
      />
      <TextField
        id="newPassword"
        name="newPassword"
        type="password"
        label="新しいパスワード"
        hint="8文字以上で、英大文字・英小文字・数字を含めてください。"
        autoComplete="new-password"
        value={newPassword}
        onChange={(event) => setNewPassword(event.target.value)}
        required
      />
      <TextField
        id="confirmPassword"
        name="confirmPassword"
        type="password"
        label="新しいパスワード（確認）"
        autoComplete="new-password"
        value={confirmPassword}
        onChange={(event) => setConfirmPassword(event.target.value)}
        required
      />
      {mismatch && <p className="text-xs text-red-600">新しいパスワードが一致しません。</p>}
      <ErrorMessage message={error} />
      {success && (
        <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          パスワードを変更しました。他の端末ではログアウトされました。
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Link
          href="/account"
          className="inline-flex h-9 items-center justify-center rounded-md border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          戻る
        </Link>
        <SubmitButton
          pending={pending}
          pendingLabel="変更中..."
          disabled={currentPassword === "" || newPassword === "" || confirmPassword === "" || mismatch}
          className="sm:w-auto sm:px-6"
        >
          パスワードを変更
        </SubmitButton>
      </div>
    </form>
  );
}
