import { createHash, randomBytes } from "node:crypto";
import { Prisma, UserRole } from "../../../app/generated/prisma/client";
import { prisma } from "../prisma";
import { AuthError } from "./errors";

export const SESSION_COOKIE_NAME = "reservehub_session";
export const SESSION_DURATION_SECONDS = 7 * 24 * 60 * 60;

const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// 認証情報の検証とユーザー行のロックを、呼び出し元の同じトランザクション内で行う。
export async function createSession(tx: Prisma.TransactionClient, userId: bigint) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DURATION_SECONDS * 1000);
  await tx.session.create({
    data: { userId, tokenHash: hashToken(token), expiresAt },
  });
  return { token, expiresAt };
}

export async function getSessionUser(token: string | undefined) {
  if (!token || !tokenPattern.test(token)) {
    return null;
  }
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      expiresAt: true,
      revokedAt: true,
      user: { select: { id: true, name: true, email: true, role: true, deletedAt: true } },
    },
  });
  if (!session || session.revokedAt || session.expiresAt <= new Date() || session.user.deletedAt) {
    return null;
  }
  const { id, name, email, role } = session.user;
  return { id, name, email, role };
}

export async function requireUser(token: string | undefined) {
  const user = await getSessionUser(token);
  if (!user) {
    throw new AuthError("UNAUTHORIZED", "ログインが必要です。");
  }
  return user;
}

export async function requireAdmin(token: string | undefined) {
  const user = await requireUser(token);
  if (user.role !== UserRole.ADMIN) {
    throw new AuthError("FORBIDDEN", "管理者権限が必要です。");
  }
  return user;
}

export async function revokeSession(token: string): Promise<void> {
  if (!tokenPattern.test(token)) {
    throw new AuthError("UNAUTHORIZED", "セッションが無効です。");
  }
  await prisma.session.updateMany({
    where: { tokenHash: hashToken(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeUserSessions(tx: Prisma.TransactionClient, userId: bigint): Promise<void> {
  await tx.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

// 現在のセッション（currentToken）以外を無効化する。パスワード変更時に使う。
export async function revokeOtherUserSessions(
  tx: Prisma.TransactionClient,
  userId: bigint,
  currentToken: string,
): Promise<void> {
  await tx.session.updateMany({
    where: { userId, revokedAt: null, tokenHash: { not: hashToken(currentToken) } },
    data: { revokedAt: new Date() },
  });
}
