"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ErrorMessage } from "@/src/components/ui/error-message";
import { SubmitButton } from "@/src/components/ui/submit-button";
import { TextAreaField } from "@/src/components/ui/text-area-field";
import { TextField } from "@/src/components/ui/text-field";
import { requestJson } from "@/src/lib/client/request-json";

type RoomFormProps = {
  room?: { id: string; name: string; description: string; capacity: number };
};

export function RoomForm({ room }: RoomFormProps) {
  const router = useRouter();
  const [name, setName] = useState(room?.name ?? "");
  const [description, setDescription] = useState(room?.description ?? "");
  const [capacity, setCapacity] = useState(room ? String(room.capacity) : "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const body = { name, description, capacity: capacity.trim() === "" ? undefined : Number(capacity) };
    const result = room
      ? await requestJson("PATCH", `/api/rooms/${room.id}`, body)
      : await requestJson("POST", "/api/rooms", body);
    if (result.ok) {
      router.push(room ? `/admin/rooms/${room.id}` : "/admin/rooms");
      router.refresh();
      return;
    }
    setError(result.message);
    setPending(false);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <TextField
        id="name"
        name="name"
        label="会議室名"
        maxLength={100}
        value={name}
        onChange={(event) => setName(event.target.value)}
        required
      />
      <TextAreaField
        id="description"
        name="description"
        label="説明"
        maxLength={1000}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
      />
      <TextField
        id="capacity"
        name="capacity"
        type="number"
        inputMode="numeric"
        label="定員"
        hint="1〜1000の整数で入力してください。予約時に人数の入力は求めません。"
        min={1}
        max={1000}
        step={1}
        value={capacity}
        onChange={(event) => setCapacity(event.target.value)}
        required
      />
      <ErrorMessage message={error} />
      <div className="-mx-6 -mb-6 flex justify-end gap-3 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
        <Link
          href={room ? `/admin/rooms/${room.id}` : "/admin/rooms"}
          className="inline-flex h-9 items-center rounded-md border border-slate-200 bg-white px-5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          キャンセル
        </Link>
        <SubmitButton
          pending={pending}
          pendingLabel={room ? "保存中..." : "登録中..."}
          disabled={name.trim() === "" || capacity.trim() === ""}
          className="w-auto"
        >
          {room ? "変更を保存" : "登録する"}
        </SubmitButton>
      </div>
    </form>
  );
}
