import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";
import { NextRequest, NextResponse } from "next/server";

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString) {
  throw new Error("TEST_DATABASE_URL must point to a dedicated test database");
}
const databaseUrl = new URL(connectionString);
const databaseName = decodeURIComponent(databaseUrl.pathname.slice(1));
if (!["postgres:", "postgresql:"].includes(databaseUrl.protocol) || !databaseName.endsWith("_test")) {
  throw new Error("TEST_DATABASE_URL must point to a PostgreSQL database whose name ends in _test");
}
process.env.DATABASE_URL = connectionString;

import { hashPassword, validatePassword, verifyPassword } from "../../src/lib/auth/password";
import { AuthError } from "../../src/lib/auth/errors";
import { requireSameOrigin } from "../../src/lib/auth/csrf";

let prisma: typeof import("../../src/lib/prisma").prisma;
let session: typeof import("../../src/lib/auth/session");
let cookieHelpers: typeof import("../../src/lib/auth/cookie");

test.before(async () => {
  ({ prisma } = await import("../../src/lib/prisma"));
  session = await import("../../src/lib/auth/session");
  cookieHelpers = await import("../../src/lib/auth/cookie");
});

test.after(async () => {
  await prisma.$disconnect();
});

// bcryptの72バイト制限を超える入力が、同じパスワードとして扱われないことを確認する。
test("password policy and bcrypt verification", async () => {
  assert.throws(() => validatePassword("short"), /8文字以上/);
  assert.throws(() => validatePassword("lowercase123"), /英大文字/);
  assert.throws(() => validatePassword(`${"A".repeat(71)}a1`), /72バイト/);
  const password = `${"A".repeat(70)}a1`;
  const hash = await hashPassword(password);
  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword(`${password}x`, hash), false);
  assert.equal(await verifyPassword("WrongPass123", hash), false);
});

// セッションの保存・失効・削除ユーザー・現在の管理者権限を実DBで確認する。
test("session lifecycle and authorization", async () => {
  const { createSession, getSessionUser, requireUser, requireAdmin, revokeSession, revokeUserSessions, SESSION_DURATION_SECONDS } = session;
  const [database] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  assert.equal(database.name, databaseName);
  const user = await prisma.user.create({
    data: { name: "Session test", email: `${randomUUID()}@example.test`, passwordHash: "test" },
  });
  try {
    const makeSession = () => prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR SHARE`;
      return createSession(tx, user.id);
    });
    const before = Date.now();
    const first = await makeSession();
    assert.ok(first.expiresAt.getTime() >= before + SESSION_DURATION_SECONDS * 1000);
    assert.ok(first.expiresAt.getTime() <= Date.now() + SESSION_DURATION_SECONDS * 1000);
    const stored = await prisma.session.findUniqueOrThrow({
      where: { tokenHash: createHash("sha256").update(first.token).digest("hex") },
    });
    assert.notEqual(stored.tokenHash, first.token);
    assert.equal((await requireUser(first.token)).id, user.id);
    await assert.rejects(requireUser(undefined), (error) => error instanceof AuthError && error.status === 401);
    await assert.rejects(requireAdmin(first.token), (error) => error instanceof AuthError && error.status === 403);
    await prisma.user.update({ where: { id: user.id }, data: { role: "ADMIN" } });
    assert.equal((await requireAdmin(first.token)).id, user.id);
    await prisma.user.update({ where: { id: user.id }, data: { role: "USER" } });
    await assert.rejects(requireAdmin(first.token), (error) => error instanceof AuthError && error.status === 403);

    await revokeSession(first.token);
    assert.equal(await getSessionUser(first.token), null);
    const expired = await makeSession();
    await prisma.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    assert.equal(await getSessionUser(expired.token), null);

    const deleted = await makeSession();
    await prisma.user.update({ where: { id: user.id }, data: { deletedAt: new Date() } });
    assert.equal(await getSessionUser(deleted.token), null);
    await prisma.user.update({ where: { id: user.id }, data: { deletedAt: null } });

    const other = await makeSession();
    assert.notEqual(other.token, deleted.token);
    await prisma.$transaction((tx) => revokeUserSessions(tx, user.id));
    assert.equal(await getSessionUser(deleted.token), null);
    assert.equal(await getSessionUser(other.token), null);
    assert.equal(await getSessionUser("malformed"), null);
  } finally {
    await prisma.session.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
});

// Cookieの属性と破棄時の有効期限を確認する。
test("session cookie attributes", () => {
  const { readSessionCookie, setSessionCookie, clearSessionCookie } = cookieHelpers;
  const { SESSION_DURATION_SECONDS } = session;
  const response = new NextResponse();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_SECONDS * 1000);
  setSessionCookie(response, "test-token", expiresAt);
  const cookie = response.cookies.get("reservehub_session");
  assert.equal(cookie?.httpOnly, true);
  assert.equal(cookie?.sameSite, "lax");
  assert.equal(cookie?.path, "/");
  assert.equal(cookie?.secure, process.env.NODE_ENV === "production");
  assert.equal(cookie?.maxAge, SESSION_DURATION_SECONDS);
  const request = new NextRequest("http://localhost", { headers: { cookie: "reservehub_session=test-token" } });
  assert.equal(readSessionCookie(request), "test-token");
  clearSessionCookie(response);
  assert.equal(response.cookies.get("reservehub_session")?.maxAge, 0);
});

// Originを優先し、欠落時のみRefererを利用する。どちらも不正なら拒否する。
test("CSRF origin validation", () => {
  const original = process.env.APP_URL;
  process.env.APP_URL = "https://reserve.example.test";
  try {
    const request = (headers: Record<string, string>) => new Request("https://reserve.example.test/api", { headers });
    assert.doesNotThrow(() => requireSameOrigin(request({ origin: "https://reserve.example.test" })));
    assert.doesNotThrow(() => requireSameOrigin(request({ referer: "https://reserve.example.test/path" })));
    const invalidHeaders: Record<string, string>[] = [
      {},
      { origin: "null" },
      { origin: "https://evil.example.test", referer: "https://reserve.example.test/path" },
      { origin: "https://reserve.example.test.evil.example" },
      { origin: "https://reserve.example.test/path" },
    ];
    for (const headers of invalidHeaders) {
      assert.throws(() => requireSameOrigin(request(headers)), (error) => error instanceof AuthError && error.status === 403);
    }
  } finally {
    if (original === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = original;
  }
});
