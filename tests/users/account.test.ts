import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { NextRequest } from "next/server";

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
process.env.APP_URL = "http://localhost:3000";

const OLD_PASSWORD = "OldPassw0rd";
const origin = process.env.APP_URL!;

type MeRoute = typeof import("../../app/api/users/me/route");
type PasswordRoute = typeof import("../../app/api/users/me/password/route");

let me: MeRoute;
let passwordRoute: PasswordRoute;
let prisma: typeof import("../../src/lib/prisma").prisma;
let createSession: typeof import("../../src/lib/auth/session").createSession;
let hashPassword: typeof import("../../src/lib/auth/password").hashPassword;
const createdUserIds: bigint[] = [];
const createdRoomIds: bigint[] = [];

test.before(async () => {
  me = await import("../../app/api/users/me/route");
  passwordRoute = await import("../../app/api/users/me/password/route");
  ({ prisma } = await import("../../src/lib/prisma"));
  ({ createSession } = await import("../../src/lib/auth/session"));
  ({ hashPassword } = await import("../../src/lib/auth/password"));
});

test.after(async () => {
  await prisma.reservation.deleteMany({ where: { userId: { in: createdUserIds } } });
  await prisma.session.deleteMany({ where: { userId: { in: createdUserIds } } });
  await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await prisma.room.deleteMany({ where: { id: { in: createdRoomIds } } });
  await prisma.$disconnect();
});

function req(method: string, path: string, options: { body?: unknown; cookie?: string; origin?: string } = {}) {
  const headers = new Headers({ "content-type": "application/json" });
  const requestOrigin = options.origin ?? (method === "GET" ? undefined : origin);
  if (requestOrigin) headers.set("origin", requestOrigin);
  if (options.cookie) headers.set("cookie", options.cookie);
  return new NextRequest(`http://localhost:3000${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

// 指定ユーザーのセッションを複数作成し、Cookie 文字列を返す。
async function createUserWithSessions(count: number) {
  const user = await prisma.user.create({
    data: {
      name: "Account Tester",
      email: `account-${randomUUID()}@example.test`,
      passwordHash: await hashPassword(OLD_PASSWORD),
      role: "USER",
    },
  });
  createdUserIds.push(user.id);
  const cookies: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const { token } = await prisma.$transaction((tx) => createSession(tx, user.id));
    cookies.push(`reservehub_session=${token}`);
  }
  return { user, cookies };
}

test("profile read requires a session and returns only the caller", async () => {
  assert.equal((await me.GET(req("GET", "/api/users/me"))).status, 401);

  const { user, cookies } = await createUserWithSessions(1);
  const response = await me.GET(req("GET", "/api/users/me", { cookie: cookies[0] }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.user.id, user.id.toString());
  assert.equal("passwordHash" in body.user, false);
});

test("name-only update does not require the password; email change does", async () => {
  const { user, cookies } = await createUserWithSessions(1);
  const patch = (body: unknown) => me.PATCH(req("PATCH", "/api/users/me", { cookie: cookies[0], body }));

  const nameOnly = await patch({ name: "Renamed", email: user.email });
  assert.equal(nameOnly.status, 200);
  assert.equal((await nameOnly.json()).user.name, "Renamed");

  const newEmail = `changed-${randomUUID()}@example.test`;
  const withoutPassword = await patch({ name: "Renamed", email: newEmail });
  assert.equal(withoutPassword.status, 403);
  assert.equal((await withoutPassword.json()).error.code, "INVALID_CURRENT_PASSWORD");

  const wrongPassword = await patch({ name: "Renamed", email: newEmail, currentPassword: "WrongPassw0rd" });
  assert.equal(wrongPassword.status, 403);

  const unchanged = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(unchanged.email, user.email);
});

test("email change rejects an active user's address but allows one held by a soft-deleted account", async () => {
  const { user, cookies } = await createUserWithSessions(1);
  const patch = (email: string) =>
    me.PATCH(
      req("PATCH", "/api/users/me", {
        cookie: cookies[0],
        body: { name: "Tester", email, currentPassword: OLD_PASSWORD },
      }),
    );

  const active = await createUserWithSessions(0);
  const conflict = await patch(active.user.email);
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).error.code, "EMAIL_ALREADY_EXISTS");

  const deleted = await createUserWithSessions(0);
  const deletedEmail = `deleted-${randomUUID()}@example.test`;
  await prisma.user.update({ where: { id: deleted.user.id }, data: { email: deletedEmail, deletedAt: new Date() } });
  const reused = await patch(deletedEmail);
  assert.equal(reused.status, 200);
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).email, deletedEmail);
});

test("password change checks the current password and revokes other sessions only", async () => {
  const { cookies } = await createUserWithSessions(2);
  const [current, other] = cookies;
  const change = (cookie: string, body: unknown) =>
    passwordRoute.PATCH(req("PATCH", "/api/users/me/password", { cookie, body }));

  const wrong = await change(current, { currentPassword: "WrongPassw0rd", newPassword: "NewPassw0rd" });
  assert.equal(wrong.status, 403);
  assert.equal((await wrong.json()).error.code, "INVALID_CURRENT_PASSWORD");

  const ok = await change(current, { currentPassword: OLD_PASSWORD, newPassword: "NewPassw0rd" });
  assert.equal(ok.status, 200);

  assert.equal((await me.GET(req("GET", "/api/users/me", { cookie: current }))).status, 200);
  assert.equal((await me.GET(req("GET", "/api/users/me", { cookie: other }))).status, 401);
});

test("account deletion is blocked by future reservations and clears the session when allowed", async () => {
  const room = await prisma.room.create({ data: { name: `room-${randomUUID()}`, capacity: 4 } });
  createdRoomIds.push(room.id);
  const { user, cookies } = await createUserWithSessions(1);
  const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const reservation = await prisma.reservation.create({
    data: {
      userId: user.id,
      roomId: room.id,
      startAt: future,
      endAt: new Date(future.getTime() + 60 * 60 * 1000),
      status: "RESERVED",
    },
  });

  const blocked = await me.DELETE(req("DELETE", "/api/users/me", { cookie: cookies[0] }));
  assert.equal(blocked.status, 409);
  assert.equal((await blocked.json()).error.code, "HAS_FUTURE_RESERVATIONS");

  await prisma.reservation.update({ where: { id: reservation.id }, data: { status: "CANCELED" } });
  const deleted = await me.DELETE(req("DELETE", "/api/users/me", { cookie: cookies[0] }));
  assert.equal(deleted.status, 200);
  assert.match(deleted.headers.get("set-cookie") ?? "", /reservehub_session=;/);

  const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.ok(stored.deletedAt instanceof Date);
  assert.equal((await me.GET(req("GET", "/api/users/me", { cookie: cookies[0] }))).status, 401);
});

// 初期管理者は自分自身で削除できないこと（管理者が他にいても拒否される）。
test("initial administrator cannot delete its own account", async () => {
  const { user, cookies } = await createUserWithSessions(1);
  await prisma.user.update({ where: { id: user.id }, data: { role: "ADMIN", isInitialAdmin: true } });

  const blocked = await me.DELETE(req("DELETE", "/api/users/me", { cookie: cookies[0] }));
  assert.equal(blocked.status, 409);
  assert.equal((await blocked.json()).error.code, "INITIAL_ADMIN_PROTECTED");
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).deletedAt, null);
});

// 予約登録（ユーザー行を FOR SHARE）が先に進行中なら、アカウント削除はその予約を確認して拒否されること。
test("account deletion is serialized with concurrent reservation inserts", async () => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const room = await prisma.room.create({ data: { name: `room-${randomUUID()}`, capacity: 4 } });
    createdRoomIds.push(room.id);
    const { user, cookies } = await createUserWithSessions(1);
    const startAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

    let markLocked!: () => void;
    const locked = new Promise<void>((resolve) => (markLocked = resolve));
    const insertReservation = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR SHARE`;
      markLocked();
      await new Promise((resolve) => setTimeout(resolve, 100));
      return tx.reservation.create({
        data: { userId: user.id, roomId: room.id, startAt, endAt: new Date(startAt.getTime() + 60 * 60 * 1000) },
      });
    });
    await locked;

    const deletion = me.DELETE(req("DELETE", "/api/users/me", { cookie: cookies[0] }));
    const [, response] = await Promise.all([insertReservation, deletion]);

    assert.equal(response.status, 409);
    assert.equal((await response.json()).error.code, "HAS_FUTURE_RESERVATIONS");
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).deletedAt, null);
  }
});

// 同じ現在のパスワードによる変更が同時に来ても、先に確定した1件だけが成功すること（ユーザー行ロックによる直列化）。
test("concurrent password changes with the same current password succeed only once", async () => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { user, cookies } = await createUserWithSessions(1);
    const change = (newPassword: string) =>
      passwordRoute.PATCH(
        req("PATCH", "/api/users/me/password", {
          cookie: cookies[0],
          body: { currentPassword: OLD_PASSWORD, newPassword },
        }),
      );

    const responses = await Promise.all([change("FirstPassw0rd"), change("SecondPassw0rd")]);

    assert.deepEqual(responses.map((response) => response.status).sort(), [200, 403]);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    const winner = responses[0].status === 200 ? "FirstPassw0rd" : "SecondPassw0rd";
    const { verifyPassword } = await import("../../src/lib/auth/password");
    assert.equal(await verifyPassword(winner, stored.passwordHash), true);
  }
});
