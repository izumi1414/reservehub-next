import { AuthError } from "./errors";

export function requireSameOrigin(request: Request): void {
  const appUrl = process.env.APP_URL;
  if (!appUrl) {
    throw new Error("環境変数 APP_URL を設定してください。");
  }

  const expected = new URL(appUrl);
  if (!["http:", "https:"].includes(expected.protocol) || expected.username || expected.password) {
    throw new Error("環境変数 APP_URL にはHTTPまたはHTTPSのURLを設定してください。");
  }

  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const source = origin ?? referer;
  let actualOrigin: string;
  try {
    actualOrigin = source ? new URL(source).origin : "";
  } catch {
    throw new AuthError("FORBIDDEN", "リクエスト元を確認できません。");
  }
  if (actualOrigin !== expected.origin || (origin !== null && origin !== actualOrigin)) {
    throw new AuthError("FORBIDDEN", "リクエスト元を確認できません。");
  }
}
