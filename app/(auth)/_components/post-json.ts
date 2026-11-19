export type PostResult = { ok: true } | { ok: false; message: string };

export async function postJson(url: string, body: unknown): Promise<PostResult> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.ok) {
      return { ok: true };
    }
    const data = await response.json().catch(() => null);
    return {
      ok: false,
      message: data?.error?.message ?? "エラーが発生しました。時間をおいて再度お試しください。",
    };
  } catch {
    return { ok: false, message: "通信に失敗しました。ネットワーク接続を確認してください。" };
  }
}
