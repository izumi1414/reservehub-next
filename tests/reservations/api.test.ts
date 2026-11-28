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

type CreateRoute = typeof import("../../app/api/reservations/route");
type MyRoute = typeof import("../../app/api/reservations/me/route");
type CancelRoute = typeof import("../../app/api/reservations/[reservationId]/cancel/route");
type AdminListRoute = typeof import("../../app/api/admin/reservations/route");

let createRoute: CreateRoute;
let myRoute: MyRoute;
let cancelRoute: CancelRoute;
let adminListRoute: AdminListRoute;
let prisma: typeof import("../../src/lib/prisma").prisma;
let adminCookie: string;
let userCookie: string;
let otherCookie: string;
const createdUserIds: bigint[] = [];
const roomNames: string[] = [];
const origin = process.env.APP_URL!;

test.before(async () => {
  createRoute = await import("../../app/api/reservations/route");
  myRoute = await import("../../app/api/reservations/me/route");
  cancelRoute = await import("../../app/api/reservations/[reservationId]/cancel/route");
  adminListRoute = await import("../../app/api/admin/reservations/route");
  ({ prisma } = await import("../../src/lib/prisma"));
  const { createSession } = await import("../../src/lib/auth/session");

  async function createUserWithSession(role: "ADMIN" | "USER") {
    const user = await prisma.user.create({
      data: {
        name: `${role} Reservation Tester`,
        email: `reservation-${role}-${randomUUID()}@example.test`,
        passwordHash: "unused",
        role,
      },
    });
    createdUserIds.push(user.id);
    const { token } = await prisma.$transaction((tx) => createSession(tx, user.id));
    return `reservehub_session=${token}`;
  }

  adminCookie = await createUserWithSession("ADMIN");
  userCookie = await createUserWithSession("USER");
  otherCookie = await createUserWithSession("USER");
});

test.after(async () => {
  const roomIds = (
    await prisma.room.findMany({ where: { name: { in: roomNames } }, select: { id: true } })
  ).map((room) => room.id);
  await prisma.reservation.deleteMany({ where: { roomId: { in: roomIds } } });
  await prisma.roomAvailability.deleteMany({ where: { roomId: { in: roomIds } } });
  await prisma.room.deleteMany({ where: { id: { in: roomIds } } });
  await prisma.session.deleteMany({ where: { userId: { in: createdUserIds } } });
  await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await prisma.$disconnect();
});

function request(
  method: string,
  path: string,
  options: { body?: unknown; cookie?: string; requestOrigin?: string } = {},
) {
  const headers = new Headers({ "content-type": "application/json" });
  const requestOrigin = options.requestOrigin ?? (method === "GET" ? undefined : origin);
  if (requestOrigin) headers.set("origin", requestOrigin);
  if (options.cookie) headers.set("cookie", options.cookie);
  return new NextRequest(`http://localhost:3000${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

function reservationContext(reservationId: string) {
  return { params: Promise.resolve({ reservationId }) } as never;
}

async function createRoom(label: string, isActive = true) {
  const name = `${label}-${randomUUID()}`;
  roomNames.push(name);
  return prisma.room.create({ data: { name, capacity: 8, isActive } });
}

function jst(day: number, hour: number, minute = 0, year = 2032) {
  return `${year}-01-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+09:00`;
}

async function book(cookie: string, roomId: bigint, startAt: string, endAt: string) {
  return createRoute.POST(
    request("POST", "/api/reservations", { cookie, body: { roomId: Number(roomId), startAt, endAt } }),
  );
}

async function addAvailability(roomId: bigint, startAt: string, endAt: string) {
  return prisma.roomAvailability.create({
    data: { roomId, startAt: new Date(startAt), endAt: new Date(endAt) },
  });
}

test("reservation endpoints enforce authentication and CSRF", async () => {
  const room = await createRoom("reservation-auth");
  await addAvailability(room.id, jst(5, 9), jst(5, 10));

  const unauthenticated = await createRoute.POST(
    request("POST", "/api/reservations", {
      body: { roomId: Number(room.id), startAt: jst(5, 9), endAt: jst(5, 10) },
    }),
  );
  assert.equal(unauthenticated.status, 401);

  const crossOrigin = await createRoute.POST(
    request("POST", "/api/reservations", {
      cookie: userCookie,
      requestOrigin: "https://evil.example",
      body: { roomId: Number(room.id), startAt: jst(5, 9), endAt: jst(5, 10) },
    }),
  );
  assert.equal(crossOrigin.status, 403);

  const adminList = await adminListRoute.GET(request("GET", "/api/admin/reservations", { cookie: userCookie }));
  assert.equal(adminList.status, 403);
});

test("reservation creation validates input and allows spans across adjacent availability", async () => {
  const room = await createRoom("reservation-create");
  await addAvailability(room.id, jst(6, 9), jst(6, 10));
  await addAvailability(room.id, jst(6, 10), jst(6, 11));

  const spanning = await book(userCookie, room.id, jst(6, 9), jst(6, 11));
  assert.equal(spanning.status, 201);
  const body = (await spanning.json()) as { reservation: { status: string; roomId: string } };
  assert.equal(body.reservation.status, "RESERVED");
  assert.equal(body.reservation.roomId, room.id.toString());

  assert.equal((await book(userCookie, room.id, jst(6, 9), jst(6, 10))).status, 409);
  assert.equal((await book(userCookie, room.id, jst(6, 9, 15), jst(6, 10))).status, 400);

  const withUserId = await createRoute.POST(
    request("POST", "/api/reservations", {
      cookie: userCookie,
      body: { roomId: Number(room.id), userId: 1, startAt: jst(6, 9), endAt: jst(6, 10) },
    }),
  );
  assert.equal(withUserId.status, 400);
});

test("reservation creation rejects out-of-range, inactive and deadline-passed bookings", async () => {
  const room = await createRoom("reservation-rules");
  await addAvailability(room.id, jst(7, 9), jst(7, 10));
  const inactive = await createRoom("reservation-inactive", false);
  await addAvailability(inactive.id, jst(7, 9), jst(7, 10));

  const outside = await book(userCookie, room.id, jst(7, 10), jst(7, 11));
  assert.equal(outside.status, 409);
  assert.equal(((await outside.json()) as { error: { code: string } }).error.code, "OUTSIDE_AVAILABILITY");

  assert.equal((await book(userCookie, inactive.id, jst(7, 9), jst(7, 10))).status, 409);

  // 利用日の前日23:59 JSTを過ぎた日付は予約できない（過去日付で検証）。
  await addAvailability(room.id, jst(8, 9, 0, 2020), jst(8, 10, 0, 2020));
  const passed = await book(userCookie, room.id, jst(8, 9, 0, 2020), jst(8, 10, 0, 2020));
  assert.equal(passed.status, 403);
});

test("users only see and cancel their own reservations", async () => {
  const room = await createRoom("reservation-cancel");
  await addAvailability(room.id, jst(9, 9), jst(9, 12));

  const created = await book(userCookie, room.id, jst(9, 9), jst(9, 10));
  assert.equal(created.status, 201);
  const { reservation } = (await created.json()) as { reservation: { id: string } };

  const otherCancel = await cancelRoute.PATCH(
    request("PATCH", `/api/reservations/${reservation.id}/cancel`, { cookie: otherCookie }),
    reservationContext(reservation.id),
  );
  assert.equal(otherCancel.status, 404);

  const ownList = await myRoute.GET(request("GET", "/api/reservations/me", { cookie: userCookie }));
  const ownBody = (await ownList.json()) as { reservations: { id: string }[] };
  assert.ok(ownBody.reservations.some((item) => item.id === reservation.id));

  const otherList = await myRoute.GET(request("GET", "/api/reservations/me", { cookie: otherCookie }));
  const otherBody = (await otherList.json()) as { reservations: { id: string }[] };
  assert.ok(!otherBody.reservations.some((item) => item.id === reservation.id));

  const canceled = await cancelRoute.PATCH(
    request("PATCH", `/api/reservations/${reservation.id}/cancel`, { cookie: userCookie }),
    reservationContext(reservation.id),
  );
  assert.equal(canceled.status, 200);
  assert.equal(((await canceled.json()) as { reservation: { status: string } }).reservation.status, "CANCELED");

  const cancelAgain = await cancelRoute.PATCH(
    request("PATCH", `/api/reservations/${reservation.id}/cancel`, { cookie: userCookie }),
    reservationContext(reservation.id),
  );
  assert.equal(cancelAgain.status, 409);

  // キャンセル後は同じ時間帯を再予約できる。
  assert.equal((await book(otherCookie, room.id, jst(9, 9), jst(9, 10))).status, 201);
});

test("admin reservation list returns paginated results", async () => {
  const room = await createRoom("reservation-admin");
  await addAvailability(room.id, jst(10, 9), jst(10, 10));
  assert.equal((await book(userCookie, room.id, jst(10, 9), jst(10, 10))).status, 201);

  const response = await adminListRoute.GET(
    request(
      "GET",
      `/api/admin/reservations?limit=1&from=${encodeURIComponent(jst(10, 0))}&to=${encodeURIComponent(jst(11, 0))}`,
      { cookie: adminCookie },
    ),
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { reservations: unknown[]; pagination: { limit: number; total: number } };
  assert.equal(body.reservations.length, 1);
  assert.equal(body.pagination.limit, 1);
  assert.equal(body.pagination.total, 1);
});

test("admin reservation list reports finished reservations as COMPLETED without writing", async () => {
  const room = await createRoom("admin-completed");
  const user = await prisma.user.create({
    data: {
      name: "Finished Reservation User",
      email: `finished-${randomUUID()}@example.test`,
      passwordHash: "unused",
    },
  });
  createdUserIds.push(user.id);
  const reservation = await prisma.reservation.create({
    data: {
      userId: user.id,
      roomId: room.id,
      startAt: new Date("2020-01-10T09:00:00+09:00"),
      endAt: new Date("2020-01-10T10:00:00+09:00"),
      status: "RESERVED",
    },
  });
  const id = reservation.id.toString();
  const nameParam = "name=Finished%20Reservation%20User";

  const completed = await adminListRoute.GET(
    request("GET", `/api/admin/reservations?status=COMPLETED&${nameParam}`, { cookie: adminCookie }),
  );
  assert.equal(completed.status, 200);
  const completedBody = (await completed.json()) as { reservations: { id: string; status: string }[] };
  assert.deepEqual(
    completedBody.reservations.map((item) => [item.id, item.status]),
    [[id, "COMPLETED"]],
  );

  const reserved = await adminListRoute.GET(
    request("GET", `/api/admin/reservations?status=RESERVED&${nameParam}`, { cookie: adminCookie }),
  );
  const reservedBody = (await reserved.json()) as { reservations: { id: string }[] };
  assert.equal(reservedBody.reservations.length, 0);

  const stored = await prisma.reservation.findUniqueOrThrow({ where: { id: reservation.id }, select: { status: true } });
  assert.equal(stored.status, "RESERVED");
});


// 認証後にアカウント削除が確定しても、削除済みユーザーの予約が登録されないこと（ユーザー行ロックによる直列化）。
test("reservation creation is rejected when the account deletion commits first", async () => {
  const { createReservation } = await import("../../src/lib/reservations/service");
  const { lockActiveUserForUpdate } = await import("../../src/lib/users/lock");
  const room = await createRoom("reservation-user-delete-race");
  await addAvailability(room.id, jst(12, 9), jst(12, 10));
  const user = await prisma.user.create({
    data: { name: "Deleting User", email: `deleting-${randomUUID()}@example.test`, passwordHash: "unused" },
  });
  createdUserIds.push(user.id);

  let markLocked!: () => void;
  const locked = new Promise<void>((resolve) => (markLocked = resolve));
  const deletion = prisma.$transaction(async (tx) => {
    await lockActiveUserForUpdate(tx, user.id);
    markLocked();
    await new Promise((resolve) => setTimeout(resolve, 100));
    await tx.user.update({ where: { id: user.id }, data: { deletedAt: new Date() } });
  });
  await locked;

  const booking = createReservation(user.id, {
    roomId: Number(room.id),
    startAt: new Date(jst(12, 9)),
    endAt: new Date(jst(12, 10)),
  });
  const [, result] = await Promise.allSettled([deletion, booking]);

  assert.equal(result.status, "rejected");
  assert.equal(await prisma.reservation.count({ where: { userId: user.id } }), 0);
});
