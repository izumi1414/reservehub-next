export type RequestResult<T> = { ok: true; data: T } | { ok: false; message: string };

export async function requestJson<T = unknown>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  url: string,
  body?: unknown,
): Promise<RequestResult<T>> {
  try {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    if (response.ok) {
      return { ok: true, data: data as T };
    }
    return {
      ok: false,
      message: data?.error?.message ?? "エラーが発生しました。時間をおいて再度お試しください。",
    };
  } catch {
    return { ok: false, message: "通信に失敗しました。ネットワーク接続を確認してください。" };
  }
}
