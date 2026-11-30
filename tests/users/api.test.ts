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

type UserJson = { id: string; role: "USER" | "ADMIN" };
type UsersRoute = typeof import("../../app/api/admin/users/route");
type RoleRoute = typeof import("../../app/api/admin/users/[userId]/role/route");

let users: UsersRoute;
let role: RoleRoute;
let prisma: typeof import("../../src/lib/prisma").prisma;
let createSession: typeof import("../../src/lib/auth/session").createSession;
let adminId: bigint;
let adminCookie: string;
let userCookie: string;
let targetId: bigint;
const createdUserIds: bigint[] = [];
const origin = process.env.APP_URL!;

test.before(async () => {
  users = await import("../../app/api/admin/users/route");
  role = await import("../../app/api/admin/users/[userId]/role/route");
  ({ prisma } = await import("../../src/lib/prisma"));
  ({ createSession } = await import("../../src/lib/auth/session"));

  async function createUserWithSession(userRole: "ADMIN" | "USER") {
    const user = await prisma.user.create({
      data: { name: `${userRole} Tester`, email: `users-${userRole}-${randomUUID()}@example.test`, passwordHash: "unused", role: userRole },
    });
    createdUserIds.push(user.id);
    const { token } = await prisma.$transaction((tx) => createSession(tx, user.id));
    return { user, cookie: `reservehub_session=${token}` };
  }
  const admin = await createUserWithSession("ADMIN");
  adminId = admin.user.id;
  adminCookie = admin.cookie;
  userCookie = (await createUserWithSession("USER")).cookie;
  targetId = (await createUserWithSession("USER")).user.id;
});

test.after(async () => {
  await prisma.session.deleteMany({ where: { userId: { in: createdUserIds } } });
  await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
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

function userContext(userId: bigint | string) {
  return { params: Promise.resolve({ userId: userId.toString() }) } as never;
}

function patchRole(cookie: string | undefined, userId: bigint | string, roleValue: unknown, options: { origin?: string } = {}) {
  return role.PATCH(
    req("PATCH", `/api/admin/users/${userId}/role`, { cookie, body: { role: roleValue }, origin: options.origin }),
    userContext(userId),
  );
}

// 認証・認可: 未ログイン401、一般ユーザーは403、別オリジンからの変更は403。
test("user endpoints enforce authentication, authorization and same-origin", async () => {
  assert.equal((await users.GET(req("GET", "/api/admin/users"))).status, 401);
  assert.equal((await users.GET(req("GET", "/api/admin/users", { cookie: userCookie }))).status, 403);
  assert.equal((await patchRole(userCookie, targetId, "ADMIN")).status, 403);
  assert.equal((await patchRole(adminCookie, targetId, "ADMIN", { origin: "https://evil.example" })).status, 403);
  assert.equal((await patchRole(undefined, targetId, "ADMIN")).status, 401);
});

test("user list filters by role and hides soft-deleted users", async () => {
  const deleted = await prisma.user.create({
    data: { name: "Deleted", email: `users-deleted-${randomUUID()}@example.test`, passwordHash: "unused", role: "ADMIN", deletedAt: new Date() },
  });
  createdUserIds.push(deleted.id);

  const all = await users.GET(req("GET", "/api/admin/users", { cookie: adminCookie }));
  assert.equal(all.status, 200);
  const allUsers = (await all.json()).users as UserJson[];
  assert.ok(allUsers.some((user) => user.id === adminId.toString()));
  assert.ok(!allUsers.some((user) => user.id === deleted.id.toString()));

  const admins = await users.GET(req("GET", "/api/admin/users?role=ADMIN", { cookie: adminCookie }));
  const adminUsers = (await admins.json()).users as UserJson[];
  assert.ok(adminUsers.some((user) => user.id === adminId.toString()));
  assert.ok(adminUsers.every((user) => user.role === "ADMIN"));

  assert.equal((await users.GET(req("GET", "/api/admin/users?role=OWNER", { cookie: adminCookie }))).status, 400);
});

test("promotion and demotion update the role and are idempotent", async () => {
  const promoted = await patchRole(adminCookie, targetId, "ADMIN");
  assert.equal(promoted.status, 200);
  assert.equal((await promoted.json()).user.role, "ADMIN");

  const again = await patchRole(adminCookie, targetId, "ADMIN");
  assert.equal(again.status, 200);

  const demoted = await patchRole(adminCookie, targetId, "USER");
  assert.equal(demoted.status, 200);
  assert.equal((await demoted.json()).user.role, "USER");
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: targetId } })).role, "USER");
});

test("business rules reject self-demotion and invalid input", async () => {
  const selfDemotion = await patchRole(adminCookie, adminId, "USER");
  assert.equal(selfDemotion.status, 409);
  assert.equal((await selfDemotion.json()).error.code, "SELF_DEMOTION_FORBIDDEN");
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: adminId } })).role, "ADMIN");

  assert.equal((await patchRole(adminCookie, targetId, "OWNER")).status, 400);
  assert.equal((await patchRole(adminCookie, targetId, "")).status, 400);
  assert.equal((await patchRole(adminCookie, "abc", "ADMIN")).status, 404);
  assert.equal((await patchRole(adminCookie, "999999999999", "ADMIN")).status, 404);
});

// 初期管理者（is_initial_admin）は、他の管理者から権限を変更できないこと。
test("initial administrator role cannot be changed by another administrator", async () => {
  const initial = await prisma.user.create({
    data: { name: "Initial Admin", email: `users-initial-${randomUUID()}@example.test`, passwordHash: "unused", role: "ADMIN", isInitialAdmin: true },
  });
  createdUserIds.push(initial.id);

  const demoted = await patchRole(adminCookie, initial.id, "USER");
  assert.equal(demoted.status, 409);
  assert.equal((await demoted.json()).error.code, "INITIAL_ADMIN_PROTECTED");
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: initial.id } })).role, "ADMIN");
});

// 同時に互いを降格させても管理者が0人にならないこと。行ロックにより片方は409 LAST_ADMINになる。
test("concurrent demotions cannot remove the last administrator", async () => {
  const other = await prisma.user.create({
    data: { name: "Other Admin", email: `users-other-${randomUUID()}@example.test`, passwordHash: "unused", role: "ADMIN" },
  });
  createdUserIds.push(other.id);
  const { token } = await prisma.$transaction((tx) => createSession(tx, other.id));
  const otherCookie = `reservehub_session=${token}`;

  // テストDB上の既存の管理者を一時的に無効化し、このテストの2名だけを管理者にする。
  const others = await prisma.user.findMany({
    where: { role: "ADMIN", deletedAt: null, id: { notIn: [adminId, other.id] } },
    select: { id: true },
  });
  const otherIds = others.map((user) => user.id);
  await prisma.user.updateMany({ where: { id: { in: otherIds } }, data: { deletedAt: new Date() } });
  try {
    const results = await Promise.all([
      patchRole(adminCookie, other.id, "USER"),
      patchRole(otherCookie, adminId, "USER"),
    ]);
    assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
    const conflict = results.find((result) => result.status === 409)!;
    assert.equal((await conflict.json()).error.code, "LAST_ADMIN");

    const remainingAdmins = await prisma.user.count({
      where: { role: "ADMIN", deletedAt: null, id: { in: [adminId, other.id] } },
    });
    assert.equal(remainingAdmins, 1);
  } finally {
    await prisma.user.updateMany({ where: { id: { in: otherIds } }, data: { deletedAt: null } });
    await prisma.user.updateMany({ where: { id: { in: [adminId, other.id] } }, data: { role: "ADMIN" } });
  }
});
