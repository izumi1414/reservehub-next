import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { NextRequest } from "next/server";
import { hashPassword } from "../../src/lib/auth/password";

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

type SignupHandler = typeof import("../../app/api/auth/signup/route").POST;
type LoginHandler = typeof import("../../app/api/auth/login/route").POST;
type MeHandler = typeof import("../../app/api/auth/me/route").GET;
type LogoutHandler = typeof import("../../app/api/auth/logout/route").POST;

let signup: SignupHandler;
let login: LoginHandler;
let me: MeHandler;
let logout: LogoutHandler;
let prisma: typeof import("../../src/lib/prisma").prisma;
const origin = process.env.APP_URL!;

test.before(async () => {
  const [signupRoute, loginRoute, meRoute, logoutRoute, prismaModule] = await Promise.all([
    import("../../app/api/auth/signup/route"),
    import("../../app/api/auth/login/route"),
    import("../../app/api/auth/me/route"),
    import("../../app/api/auth/logout/route"),
    import("../../src/lib/prisma"),
  ]);
  signup = signupRoute.POST;
  login = loginRoute.POST;
  me = meRoute.GET;
  logout = logoutRoute.POST;
  prisma = prismaModule.prisma;
});

function post(path: string, body?: unknown, cookie?: string, requestOrigin = origin) {
  const headers = new Headers({ origin: requestOrigin, "content-type": "application/json" });
  if (cookie) headers.set("cookie", cookie);
  return new NextRequest(`http://localhost:3000${path}`, {
    method: "POST",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function cookieHeader(response: Response): string {
  const cookie = response.headers.get("set-cookie");
  assert.ok(cookie);
  return cookie.split(";", 1)[0];
}

test.after(async () => {
  await prisma.$disconnect();
});

// 新規登録はUSERのみ作成し、パスワードやハッシュをレスポンスに含めない。
test("signup validates input and creates a normalized USER", async () => {
  const email = `Signup-${randomUUID()}@Example.test`;
  const response = await signup(
    post("/api/auth/signup", {
      name: "  Test User  ",
      email,
      password: "SignupPass123",
    }),
  );
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { message: "ユーザー登録が完了しました" });

  const user = await prisma.user.findFirstOrThrow({
    where: { email: email.toLowerCase(), deletedAt: null },
  });
  try {
    assert.equal(user.name, "Test User");
    assert.equal(user.role, "USER");
    assert.notEqual(user.passwordHash, "SignupPass123");

    const duplicate = await signup(
      post("/api/auth/signup", { name: "Duplicate", email, password: "SignupPass123" }),
    );
    assert.equal(duplicate.status, 409);

    for (const body of [
      { name: "No role allowed", email: `role-${randomUUID()}@example.test`, password: "SignupPass123", role: "ADMIN" },
      { name: "", email: `name-${randomUUID()}@example.test`, password: "SignupPass123" },
      { name: "Weak password", email: `weak-${randomUUID()}@example.test`, password: "weak" },
    ]) {
      const invalid = await signup(post("/api/auth/signup", body));
      assert.equal(invalid.status, 400);
    }

    const [database] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
    assert.equal(database.name, databaseName);
  } finally {
    await prisma.session.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
});

// JSONが壊れている場合やOriginが欠落する場合は入力エラーとして拒否する。
test("signup rejects malformed JSON and requests without an origin", async () => {
  const malformed = new NextRequest("http://localhost:3000/api/auth/signup", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: "{",
  });
  assert.equal((await signup(malformed)).status, 400);

  const missingBody = new NextRequest("http://localhost:3000/api/auth/signup", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
  });
  assert.equal((await signup(missingBody)).status, 400);

  const missingOrigin = new NextRequest("http://localhost:3000/api/auth/signup", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "No Origin", email: `no-origin-${randomUUID()}@example.test`, password: "NoOrigin123" }),
  });
  assert.equal((await signup(missingOrigin)).status, 403);
});

// ログインCookieでmeを取得し、ログアウト後には同じCookieが使えないことを確認する。
test("login, me, and logout flow", async () => {
  const email = `login-${randomUUID()}@example.test`;
  const signupResponse = await signup(
    post("/api/auth/signup", { name: "Login User", email, password: "LoginPass123" }),
  );
  assert.equal(signupResponse.status, 201);
  const user = await prisma.user.findFirstOrThrow({ where: { email, deletedAt: null } });

  try {
    const response = await login(post("/api/auth/login", { email: email.toUpperCase(), password: "LoginPass123" }));
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(body.user, {
      id: user.id.toString(),
      name: "Login User",
      email,
      role: "USER",
    });
    const cookie = cookieHeader(response);
    assert.match(response.headers.get("set-cookie") ?? "", /HttpOnly/i);
    assert.match(response.headers.get("set-cookie") ?? "", /SameSite=Lax/i);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/i);

    const meResponse = await me(new NextRequest("http://localhost:3000/api/auth/me", {
      headers: { cookie },
    }));
    assert.equal(meResponse.status, 200);
    assert.deepEqual(await meResponse.json(), { user: body.user });

    const logoutResponse = await logout(post("/api/auth/logout", undefined, cookie));
    assert.equal(logoutResponse.status, 200);
    assert.match(logoutResponse.headers.get("set-cookie") ?? "", /Max-Age=0/i);

    const afterLogout = await me(new NextRequest("http://localhost:3000/api/auth/me", { headers: { cookie } }));
    assert.equal(afterLogout.status, 401);
  } finally {
    await prisma.session.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
});

// 不明なメールアドレス、誤パスワード、削除済みアカウントで同じ認証エラーにする。
test("login failure does not reveal account state", async () => {
  const activeEmail = `active-${randomUUID()}@example.test`;
  const email = `deleted-${randomUUID()}@example.test`;
  const [activeUser, deletedUser] = await Promise.all([
    prisma.user.create({
      data: { name: "Active user", email: activeEmail, passwordHash: await hashPassword("ActivePass123") },
    }),
    prisma.user.create({
      data: { name: "Deleted user", email, passwordHash: "not-used", deletedAt: new Date() },
    }),
  ]);
  try {
    const attempts = [
      await login(post("/api/auth/login", { email: `unknown-${randomUUID()}@example.test`, password: "LoginPass123" })),
      await login(post("/api/auth/login", { email: activeEmail, password: "WrongPass123" })),
      await login(post("/api/auth/login", { email, password: "LoginPass123" })),
    ];
    for (const response of attempts) {
      assert.equal(response.status, 401);
      assert.deepEqual(await response.json(), {
        error: {
          code: "UNAUTHORIZED",
          message: "メールアドレスまたはパスワードが正しくありません。",
        },
      });
    }
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: [activeUser.id, deletedUser.id] } } });
  }
});

// ログイン・登録・ログアウトは同一Origin以外から実行できない。
test("mutating auth routes reject a cross-origin request", async () => {
  const signupResponse = await signup(
    post("/api/auth/signup", { name: "CSRF", email: `csrf-${randomUUID()}@example.test`, password: "CsrfTest123" }, undefined, "https://evil.example"),
  );
  const loginResponse = await login(
    post("/api/auth/login", { email: "user@example.test", password: "Whatever123" }, undefined, "https://evil.example"),
  );
  const logoutResponse = await logout(post("/api/auth/logout", undefined, undefined, "https://evil.example"));
  for (const response of [signupResponse, loginResponse, logoutResponse]) {
    assert.equal(response.status, 403);
  }
});

