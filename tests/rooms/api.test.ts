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

type RoomJson = { id: string; name: string; description: string; capacity: number; isActive: boolean };
type RoomsRoute = typeof import("../../app/api/rooms/route");
type RoomRoute = typeof import("../../app/api/rooms/[roomId]/route");
type StatusRoute = typeof import("../../app/api/rooms/[roomId]/status/route");

let rooms: RoomsRoute;
let room: RoomRoute;
let status: StatusRoute;
let prisma: typeof import("../../src/lib/prisma").prisma;
let adminCookie: string;
let userCookie: string;
const createdUserIds: bigint[] = [];
const roomNames: string[] = [];
const origin = process.env.APP_URL!;

test.before(async () => {
  rooms = await import("../../app/api/rooms/route");
  room = await import("../../app/api/rooms/[roomId]/route");
  status = await import("../../app/api/rooms/[roomId]/status/route");
  ({ prisma } = await import("../../src/lib/prisma"));
  const { createSession } = await import("../../src/lib/auth/session");

  async function createUserWithSession(role: "ADMIN" | "USER") {
    const user = await prisma.user.create({
      data: { name: `${role} Tester`, email: `rooms-${role}-${randomUUID()}@example.test`, passwordHash: "unused", role },
    });
    createdUserIds.push(user.id);
    const { token } = await prisma.$transaction((tx) => createSession(tx, user.id));
    return { user, cookie: `reservehub_session=${token}` };
  }
  adminCookie = (await createUserWithSession("ADMIN")).cookie;
  const regular = await createUserWithSession("USER");
  userCookie = regular.cookie;
});

test.after(async () => {
  const roomIds = (await prisma.room.findMany({ where: { name: { in: roomNames } }, select: { id: true } })).map((r) => r.id);
  await prisma.reservation.deleteMany({ where: { roomId: { in: roomIds } } });
  await prisma.room.deleteMany({ where: { id: { in: roomIds } } });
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

function roomContext(roomId: string) {
  return { params: Promise.resolve({ roomId }) } as never;
}

function uniqueName(label: string) {
  const name = `${label}-${randomUUID()}`;
  roomNames.push(name);
  return name;
}

async function createRoomViaApi(label: string, extra: Partial<RoomJson> = {}): Promise<RoomJson> {
  const response = await rooms.POST(
    req("POST", "/api/rooms", { cookie: adminCookie, body: { name: uniqueName(label), capacity: 6, ...extra } }),
  );
  assert.equal(response.status, 201);
  return (await response.json()).room;
}

async function addReservation(roomId: string, status: "RESERVED" | "CANCELED" | "COMPLETED", hourOffset: number) {
  const userId = createdUserIds[0];
  const startAt = new Date(Date.UTC(2031, 0, 1, hourOffset));
  return prisma.reservation.create({
    data: { userId, roomId: BigInt(roomId), startAt, endAt: new Date(startAt.getTime() + 3600_000), status },
  });
}

// 認証・認可: 未ログイン401、USERは参照のみ、管理者専用操作は403、Origin不一致は403。
test("room endpoints enforce authentication, authorization and same-origin", async () => {
  const created = await createRoomViaApi("auth");

  assert.equal((await rooms.GET(req("GET", "/api/rooms"))).status, 401);
  assert.equal((await rooms.POST(req("POST", "/api/rooms", { body: { name: "x", capacity: 1 } }))).status, 401);
  assert.equal((await room.GET(req("GET", `/api/rooms/${created.id}`), roomContext(created.id))).status, 401);

  assert.equal((await rooms.GET(req("GET", "/api/rooms", { cookie: userCookie }))).status, 200);
  assert.equal((await rooms.GET(req("GET", "/api/rooms?includeInactive=true", { cookie: userCookie }))).status, 403);
  assert.equal(
    (await rooms.POST(req("POST", "/api/rooms", { cookie: userCookie, body: { name: uniqueName("forbidden"), capacity: 2 } }))).status,
    403,
  );
  assert.equal((await room.GET(req("GET", `/api/rooms/${created.id}`, { cookie: userCookie }), roomContext(created.id))).status, 403);
  assert.equal(
    (await room.PATCH(req("PATCH", `/api/rooms/${created.id}`, { cookie: userCookie, body: { capacity: 3 } }), roomContext(created.id))).status,
    403,
  );
  assert.equal(
    (await status.PATCH(req("PATCH", `/api/rooms/${created.id}/status`, { cookie: userCookie, body: { isActive: false } }), roomContext(created.id))).status,
    403,
  );
  assert.equal((await room.DELETE(req("DELETE", `/api/rooms/${created.id}`, { cookie: userCookie }), roomContext(created.id))).status, 403);

  const crossOrigin = await room.DELETE(
    req("DELETE", `/api/rooms/${created.id}`, { cookie: adminCookie, origin: "http://evil.example" }),
    roomContext(created.id),
  );
  assert.equal(crossOrigin.status, 403);
  assert.ok(await prisma.room.findFirst({ where: { id: BigInt(created.id), deletedAt: null } }));
});

// 登録・参照・更新と入力検証、同名の会議室の重複禁止。
test("admin can create, read and update rooms with validation", async () => {
  const name = uniqueName("crud");
  const createResponse = await rooms.POST(
    req("POST", "/api/rooms", { cookie: adminCookie, body: { name: `  ${name}  `, capacity: 8 } }),
  );
  assert.equal(createResponse.status, 201);
  const created = (await createResponse.json()).room;
  assert.equal(created.name, name);
  assert.equal(created.description, "");
  assert.equal(created.capacity, 8);
  assert.equal(created.isActive, true);
  assert.equal(typeof created.id, "string");

  for (const body of [
    { name: "", capacity: 4 },
    { name: "a".repeat(101), capacity: 4 },
    { name: uniqueName("bad"), capacity: 0 },
    { name: uniqueName("bad"), capacity: 1.5 },
    { name: uniqueName("bad"), capacity: "4" },
    { name: uniqueName("bad"), capacity: 4, isActive: false },
  ]) {
    const response = await rooms.POST(req("POST", "/api/rooms", { cookie: adminCookie, body }));
    assert.equal(response.status, 400, JSON.stringify(body));
  }

  const duplicate = await rooms.POST(req("POST", "/api/rooms", { cookie: adminCookie, body: { name, capacity: 2 } }));
  assert.equal(duplicate.status, 409);
  assert.equal((await duplicate.json()).error.code, "ROOM_NAME_ALREADY_EXISTS");

  const detail = await room.GET(req("GET", `/api/rooms/${created.id}`, { cookie: adminCookie }), roomContext(created.id));
  assert.equal(detail.status, 200);
  assert.equal((await detail.json()).room.id, created.id);

  const patched = await room.PATCH(
    req("PATCH", `/api/rooms/${created.id}`, { cookie: adminCookie, body: { description: "  窓あり  ", capacity: 10 } }),
    roomContext(created.id),
  );
  assert.equal(patched.status, 200);
  const updated = (await patched.json()).room;
  assert.equal(updated.description, "窓あり");
  assert.equal(updated.capacity, 10);
  assert.equal(updated.name, name);

  const empty = await room.PATCH(req("PATCH", `/api/rooms/${created.id}`, { cookie: adminCookie, body: {} }), roomContext(created.id));
  assert.equal(empty.status, 400);

  const other = await createRoomViaApi("other");
  const rename = await room.PATCH(
    req("PATCH", `/api/rooms/${other.id}`, { cookie: adminCookie, body: { name } }),
    roomContext(other.id),
  );
  assert.equal(rename.status, 409);

  for (const badId of ["abc", "0", "-1", "99999999999999999999"]) {
    const response = await room.GET(req("GET", `/api/rooms/${badId}`, { cookie: adminCookie }), roomContext(badId));
    assert.equal(response.status, 404, badId);
  }
  assert.equal((await room.GET(req("GET", "/api/rooms/9223372036854775807", { cookie: adminCookie }), roomContext("9223372036854775807"))).status, 404);
});

// 一覧: USERは利用可能な会議室のみ、管理者はincludeInactive=trueで停止中も確認できる。
test("room list hides inactive rooms from users and shows them to admins on request", async () => {
  const active = await createRoomViaApi("list-active");
  const inactive = await createRoomViaApi("list-inactive");
  const stop = await status.PATCH(
    req("PATCH", `/api/rooms/${inactive.id}/status`, { cookie: adminCookie, body: { isActive: false } }),
    roomContext(inactive.id),
  );
  assert.equal(stop.status, 200);
  assert.equal((await stop.json()).room.isActive, false);

  const userList: RoomJson[] = (await (await rooms.GET(req("GET", "/api/rooms", { cookie: userCookie }))).json()).rooms;
  assert.ok(userList.some((r) => r.id === active.id));
  assert.ok(!userList.some((r) => r.id === inactive.id));

  const adminList: RoomJson[] = (await (await rooms.GET(req("GET", "/api/rooms?includeInactive=true", { cookie: adminCookie }))).json()).rooms;
  assert.equal(adminList.find((r) => r.id === inactive.id)?.isActive, false);
  assert.ok(adminList.some((r) => r.id === active.id));

  const invalid = await rooms.GET(req("GET", "/api/rooms?includeInactive=yes", { cookie: adminCookie }));
  assert.equal(invalid.status, 400);
});

// 利用停止: RESERVED/COMPLETEDの予約があれば不可、キャンセル済みのみなら可。再開は常に可能。
test("room can be stopped only without active reservations and can be resumed", async () => {
  async function setActive(roomId: string, isActive: boolean) {
    return status.PATCH(
      req("PATCH", `/api/rooms/${roomId}/status`, { cookie: adminCookie, body: { isActive } }),
      roomContext(roomId),
    );
  }

  for (const blocking of ["RESERVED", "COMPLETED"] as const) {
    const blocked = await createRoomViaApi(`stop-${blocking}`);
    await addReservation(blocked.id, blocking, 9);
    const response = await setActive(blocked.id, false);
    assert.equal(response.status, 409, blocking);
    assert.equal((await response.json()).error.code, "ROOM_HAS_ACTIVE_RESERVATIONS");
    assert.equal((await prisma.room.findUniqueOrThrow({ where: { id: BigInt(blocked.id) } })).isActive, true);
  }

  const canceledOnly = await createRoomViaApi("stop-canceled");
  await addReservation(canceledOnly.id, "CANCELED", 9);
  assert.equal((await setActive(canceledOnly.id, false)).status, 200);
  assert.equal((await setActive(canceledOnly.id, false)).status, 200);
  const resumed = await setActive(canceledOnly.id, true);
  assert.equal(resumed.status, 200);
  assert.equal((await resumed.json()).room.isActive, true);

  const invalid = await status.PATCH(
    req("PATCH", `/api/rooms/${canceledOnly.id}/status`, { cookie: adminCookie, body: { isActive: "no" } }),
    roomContext(canceledOnly.id),
  );
  assert.equal(invalid.status, 400);
});

// 論理削除: 有効な予約があれば不可。削除後は一覧・詳細から消え、予約履歴と同名での再登録は維持される。
test("room soft delete respects active reservations and keeps history", async () => {
  const blocked = await createRoomViaApi("delete-blocked");
  await addReservation(blocked.id, "RESERVED", 9);
  const refused = await room.DELETE(req("DELETE", `/api/rooms/${blocked.id}`, { cookie: adminCookie }), roomContext(blocked.id));
  assert.equal(refused.status, 409);
  assert.equal((await prisma.room.findUniqueOrThrow({ where: { id: BigInt(blocked.id) } })).deletedAt, null);

  const target = await createRoomViaApi("delete-ok");
  await addReservation(target.id, "CANCELED", 9);
  const deleted = await room.DELETE(req("DELETE", `/api/rooms/${target.id}`, { cookie: adminCookie }), roomContext(target.id));
  assert.equal(deleted.status, 200);

  const row = await prisma.room.findUniqueOrThrow({ where: { id: BigInt(target.id) } });
  assert.ok(row.deletedAt);
  assert.equal(await prisma.reservation.count({ where: { roomId: row.id } }), 1);

  const list: RoomJson[] = (await (await rooms.GET(req("GET", "/api/rooms?includeInactive=true", { cookie: adminCookie }))).json()).rooms;
  assert.ok(!list.some((r) => r.id === target.id));
  for (const response of [
    await room.GET(req("GET", `/api/rooms/${target.id}`, { cookie: adminCookie }), roomContext(target.id)),
    await room.PATCH(req("PATCH", `/api/rooms/${target.id}`, { cookie: adminCookie, body: { capacity: 2 } }), roomContext(target.id)),
    await status.PATCH(req("PATCH", `/api/rooms/${target.id}/status`, { cookie: adminCookie, body: { isActive: false } }), roomContext(target.id)),
    await room.DELETE(req("DELETE", `/api/rooms/${target.id}`, { cookie: adminCookie }), roomContext(target.id)),
  ]) {
    assert.equal(response.status, 404);
  }

  const reuse = await rooms.POST(req("POST", "/api/rooms", { cookie: adminCookie, body: { name: row.name, capacity: 3 } }));
  assert.equal(reuse.status, 201);
});

// 停止と予約登録が同時に走っても、予約が存在する会議室が停止状態にならないこと（行ロックによる直列化）。
test("stopping a room is serialized with concurrent reservation inserts", async () => {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const target = await createRoomViaApi(`race-${attempt}`);
    let markLocked!: () => void;
    const locked = new Promise<void>((resolve) => (markLocked = resolve));
    const insertReservation = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM rooms WHERE id = ${BigInt(target.id)} FOR SHARE`;
      markLocked();
      await new Promise((resolve) => setTimeout(resolve, 50));
      return tx.reservation.create({
        data: {
          userId: createdUserIds[0],
          roomId: BigInt(target.id),
          startAt: new Date(Date.UTC(2032, 0, 1, 9)),
          endAt: new Date(Date.UTC(2032, 0, 1, 10)),
        },
      });
    });
    await locked;
    const stop = status.PATCH(
      req("PATCH", `/api/rooms/${target.id}/status`, { cookie: adminCookie, body: { isActive: false } }),
      roomContext(target.id),
    );
    const [, stopResponse] = await Promise.all([insertReservation, stop]);
    assert.equal(stopResponse.status, 409);
    assert.equal((await prisma.room.findUniqueOrThrow({ where: { id: BigInt(target.id) } })).isActive, true);
  }
});
