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

type AvailabilityResponse = {
  id: string;
  roomId: string;
  startAt: string;
  endAt: string;
};
type AvailabilityGet = typeof import("../../app/api/rooms/[roomId]/availability/route").GET;
type BatchPost = typeof import("../../app/api/rooms/[roomId]/availability/batch/route").POST;
type AvailabilityMutations = typeof import("../../app/api/availabilities/[availabilityId]/route");

let getAvailability: AvailabilityGet;
let batchPost: BatchPost;
let mutations: AvailabilityMutations;
let prisma: typeof import("../../src/lib/prisma").prisma;
let adminCookie: string;
let userCookie: string;
const createdUserIds: bigint[] = [];
const roomNames: string[] = [];
const origin = process.env.APP_URL!;

test.before(async () => {
  ({ GET: getAvailability } = await import("../../app/api/rooms/[roomId]/availability/route"));
  ({ POST: batchPost } = await import("../../app/api/rooms/[roomId]/availability/batch/route"));
  mutations = await import("../../app/api/availabilities/[availabilityId]/route");
  ({ prisma } = await import("../../src/lib/prisma"));
  const { createSession } = await import("../../src/lib/auth/session");

  async function createUserWithSession(role: "ADMIN" | "USER") {
    const user = await prisma.user.create({
      data: {
        name: `${role} Availability Tester`,
        email: `availability-${role}-${randomUUID()}@example.test`,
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

function roomContext(roomId: string) {
  return { params: Promise.resolve({ roomId }) } as never;
}

function availabilityContext(availabilityId: string) {
  return { params: Promise.resolve({ availabilityId }) } as never;
}

async function createRoom(label: string, isActive = true) {
  const name = `${label}-${randomUUID()}`;
  roomNames.push(name);
  return prisma.room.create({ data: { name, capacity: 8, isActive } });
}

function jst(day: number, hour: number, minute = 0) {
  return `2032-01-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+09:00`;
}

async function createBatch(roomId: bigint, availabilities: { startAt: string; endAt: string }[]) {
  return batchPost(
    request("POST", `/api/rooms/${roomId}/availability/batch`, {
      cookie: adminCookie,
      body: { availabilities },
    }),
    roomContext(roomId.toString()),
  );
}

test("availability endpoints enforce authentication, admin authorization and CSRF", async () => {
  const room = await createRoom("availability-auth");
  const getPath = `/api/rooms/${room.id}/availability?from=${encodeURIComponent(jst(5, 0))}&to=${encodeURIComponent(jst(12, 0))}`;

  assert.equal((await getAvailability(request("GET", getPath), roomContext(room.id.toString()))).status, 401);

  const userGet = await getAvailability(
    request("GET", getPath, { cookie: userCookie }),
    roomContext(room.id.toString()),
  );
  assert.equal(userGet.status, 200);

  const forbidden = await batchPost(
    request("POST", `/api/rooms/${room.id}/availability/batch`, {
      cookie: userCookie,
      body: { availabilities: [{ startAt: jst(5, 9), endAt: jst(5, 18) }] },
    }),
    roomContext(room.id.toString()),
  );
  assert.equal(forbidden.status, 403);

  const crossOrigin = await batchPost(
    request("POST", `/api/rooms/${room.id}/availability/batch`, {
      cookie: adminCookie,
      requestOrigin: "https://evil.example",
      body: { availabilities: [{ startAt: jst(5, 9), endAt: jst(5, 18) }] },
    }),
    roomContext(room.id.toString()),
  );
  assert.equal(crossOrigin.status, 403);

  const badMutationOrigin = await mutations.DELETE(
    request("DELETE", "/api/availabilities/999", {
      cookie: adminCookie,
      requestOrigin: "https://evil.example",
    }),
    availabilityContext("999"),
  );
  assert.equal(badMutationOrigin.status, 403);
});

test("availability GET validates period, excludes canceled reservations, and hides inactive rooms from users", async () => {
  const room = await createRoom("availability-get");
  const created = await createBatch(room.id, [{ startAt: jst(5, 9), endAt: jst(5, 18) }]);
  assert.equal(created.status, 201);

  for (const status of ["RESERVED", "CANCELED"] as const) {
    await prisma.reservation.create({
      data: {
        roomId: room.id,
        userId: createdUserIds[0],
        startAt: new Date(jst(5, status === "RESERVED" ? 9 : 11)),
        endAt: new Date(jst(5, status === "RESERVED" ? 10 : 12)),
        status,
      },
    });
  }

  const path = `/api/rooms/${room.id}/availability?from=${encodeURIComponent(jst(5, 0))}&to=${encodeURIComponent(jst(12, 0))}`;
  const response = await getAvailability(
    request("GET", path, { cookie: userCookie }),
    roomContext(room.id.toString()),
  );
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.availabilities.length, 1);
  assert.equal(typeof body.availabilities[0].id, "string");
  assert.equal(body.reservations.length, 1);
  assert.equal(body.reservations[0].status, "RESERVED");

  for (const query of [
    "",
    `?from=${encodeURIComponent(jst(5, 0))}`,
    `?from=2023-01-01&to=2023-01-02`,
    `?from=${encodeURIComponent(jst(12, 0))}&to=${encodeURIComponent(jst(5, 0))}`,
    `?from=${encodeURIComponent(jst(5, 0))}&to=${encodeURIComponent("2032-03-01T00:00:00+09:00")}`,
  ]) {
    assert.equal(
      (
        await getAvailability(
          request("GET", `/api/rooms/${room.id}/availability${query}`, { cookie: adminCookie }),
          roomContext(room.id.toString()),
        )
      ).status,
      400,
    );
  }

  await prisma.room.update({ where: { id: room.id }, data: { isActive: false } });
  assert.equal(
    (await getAvailability(request("GET", path, { cookie: userCookie }), roomContext(room.id.toString()))).status,
    404,
  );
  assert.equal(
    (await getAvailability(request("GET", path, { cookie: adminCookie }), roomContext(room.id.toString()))).status,
    200,
  );
});

test("batch registration validates input, is atomic, and rejects overlaps", async () => {
  const room = await createRoom("availability-batch");

  for (const body of [
    {},
    { availabilities: [] },
    { availabilities: [{ startAt: jst(5, 10), endAt: jst(5, 10) }] },
    { availabilities: [{ startAt: jst(5, 18), endAt: jst(5, 9) }] },
    { availabilities: [{ startAt: "2032-01-05T09:00:00", endAt: jst(5, 18) }] },
    { availabilities: [{ startAt: jst(5, 9), endAt: jst(5, 18), extra: true }] },
  ]) {
    const response = await batchPost(
      request("POST", `/api/rooms/${room.id}/availability/batch`, { cookie: adminCookie, body }),
      roomContext(room.id.toString()),
    );
    assert.equal(response.status, 400, JSON.stringify(body));
  }

  const internalOverlap = await createBatch(room.id, [
    { startAt: jst(5, 9), endAt: jst(5, 12) },
    { startAt: jst(5, 11), endAt: jst(5, 14) },
  ]);
  assert.equal(internalOverlap.status, 409);
  assert.equal(await prisma.roomAvailability.count({ where: { roomId: room.id } }), 0);

  const first = await createBatch(room.id, [
    { startAt: jst(5, 9), endAt: jst(5, 12) },
    { startAt: jst(6, 9), endAt: jst(6, 12) },
  ]);
  assert.equal(first.status, 201);
  const created = (await first.json()).availabilities as AvailabilityResponse[];
  assert.equal(created.length, 2);
  assert.equal(typeof created[0].id, "string");

  const dbOverlap = await createBatch(room.id, [
    { startAt: jst(7, 9), endAt: jst(7, 12) },
    { startAt: jst(5, 10), endAt: jst(5, 11) },
  ]);
  assert.equal(dbOverlap.status, 409);
  assert.equal((await dbOverlap.json()).error.code, "AVAILABILITY_OVERLAP");
  assert.equal(await prisma.roomAvailability.count({ where: { roomId: room.id } }), 2);

  await prisma.room.update({ where: { id: room.id }, data: { isActive: false } });
  const inactive = await createBatch(room.id, [{ startAt: jst(8, 9), endAt: jst(8, 18) }]);
  assert.equal(inactive.status, 409);
  assert.equal((await inactive.json()).error.code, "ROOM_INACTIVE");
});

test("update and delete are blocked only by non-canceled reservations", async () => {
  const room = await createRoom("availability-mutations");
  const batch = await createBatch(room.id, [
    { startAt: jst(5, 9), endAt: jst(5, 18) },
    { startAt: jst(6, 9), endAt: jst(6, 18) },
  ]);
  assert.equal(batch.status, 201);
  const [first, second] = (await batch.json()).availabilities as AvailabilityResponse[];

  for (const status of ["RESERVED", "COMPLETED"] as const) {
    const target = status === "RESERVED" ? first : second;
    await prisma.reservation.create({
      data: {
        roomId: room.id,
        userId: createdUserIds[0],
        startAt: new Date(status === "RESERVED" ? jst(5, 10) : jst(6, 10)),
        endAt: new Date(status === "RESERVED" ? jst(5, 11) : jst(6, 11)),
        status,
      },
    });
    const blockedPatch = await mutations.PATCH(
      request("PATCH", `/api/availabilities/${target.id}`, {
        cookie: adminCookie,
        body: { startAt: jst(status === "RESERVED" ? 5 : 6, 8), endAt: jst(status === "RESERVED" ? 5 : 6, 18) },
      }),
      availabilityContext(target.id),
    );
    assert.equal(blockedPatch.status, 409);
    assert.equal((await blockedPatch.json()).error.code, "AVAILABILITY_HAS_ACTIVE_RESERVATIONS");

    const blockedDelete = await mutations.DELETE(
      request("DELETE", `/api/availabilities/${target.id}`, { cookie: adminCookie }),
      availabilityContext(target.id),
    );
    assert.equal(blockedDelete.status, 409);
  }

  const canceledRoom = await createRoom("availability-canceled");
  const canceledBatch = await createBatch(canceledRoom.id, [{ startAt: jst(7, 9), endAt: jst(7, 18) }]);
  const [canceledAvailability] = (await canceledBatch.json()).availabilities as AvailabilityResponse[];
  await prisma.reservation.create({
    data: {
      roomId: canceledRoom.id,
      userId: createdUserIds[0],
      startAt: new Date(jst(7, 10)),
      endAt: new Date(jst(7, 11)),
      status: "CANCELED",
    },
  });

  const updated = await mutations.PATCH(
    request("PATCH", `/api/availabilities/${canceledAvailability.id}`, {
      cookie: adminCookie,
      body: { startAt: jst(7, 8), endAt: jst(7, 17) },
    }),
    availabilityContext(canceledAvailability.id),
  );
  assert.equal(updated.status, 200);
  const updatedBody = await updated.json();
  assert.equal(updatedBody.availability.id, canceledAvailability.id);
  assert.equal(updatedBody.availability.roomId, canceledRoom.id.toString());

  const deleted = await mutations.DELETE(
    request("DELETE", `/api/availabilities/${canceledAvailability.id}`, { cookie: adminCookie }),
    availabilityContext(canceledAvailability.id),
  );
  assert.equal(deleted.status, 200);
  assert.equal(await prisma.roomAvailability.count({ where: { id: BigInt(canceledAvailability.id) } }), 0);

  for (const badId of ["0", "-1", "abc", "99999999999999999999"]) {
    const notFound = await mutations.DELETE(
      request("DELETE", `/api/availabilities/${badId}`, { cookie: adminCookie }),
      availabilityContext(badId),
    );
    assert.equal(notFound.status, 404);
  }
});

test("availability deletion serializes with concurrent reservation insertion", async () => {
  const room = await createRoom("availability-race");
  const batch = await createBatch(room.id, [{ startAt: jst(5, 9), endAt: jst(5, 18) }]);
  const [availability] = (await batch.json()).availabilities as AvailabilityResponse[];

  let markLocked!: () => void;
  const locked = new Promise<void>((resolve) => (markLocked = resolve));
  const insert = prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM rooms WHERE id = ${room.id} FOR SHARE`;
    markLocked();
    await new Promise((resolve) => setTimeout(resolve, 50));
    return tx.reservation.create({
      data: {
        roomId: room.id,
        userId: createdUserIds[0],
        startAt: new Date(jst(5, 10)),
        endAt: new Date(jst(5, 11)),
      },
    });
  });
  await locked;

  const deletion = mutations.DELETE(
    request("DELETE", `/api/availabilities/${availability.id}`, { cookie: adminCookie }),
    availabilityContext(availability.id),
  );
  const [, response] = await Promise.all([insert, deletion]);
  assert.equal(response.status, 409);
  assert.ok(
    await prisma.roomAvailability.findUnique({ where: { id: BigInt(availability.id) } }),
  );
});
