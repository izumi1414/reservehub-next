import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import pg from "pg";

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString) {
  throw new Error("TEST_DATABASE_URL must point to a dedicated test database");
}

const databaseUrl = new URL(connectionString);
const databaseName = decodeURIComponent(databaseUrl.pathname.slice(1));
if (!["postgres:", "postgresql:"].includes(databaseUrl.protocol) || !databaseName.endsWith("_test")) {
  throw new Error("TEST_DATABASE_URL must point to a PostgreSQL database whose name ends in _test");
}

async function inTransaction(run) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    const result = await client.query("SELECT current_database() AS name");
    assert.equal(result.rows[0].name, databaseName);
    await client.query("BEGIN");
    try {
      await run(client);
    } finally {
      await client.query("ROLLBACK");
    }
  } finally {
    await client.end();
  }
}

async function createUser(client, email = `${randomUUID()}@example.test`) {
  const { rows } = await client.query(
    "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id",
    ["Test user", email, "test-hash"],
  );
  return rows[0].id;
}

async function createRoom(client, name = randomUUID()) {
  const { rows } = await client.query(
    "INSERT INTO rooms (name, capacity) VALUES ($1, 1) RETURNING id",
    [name],
  );
  return rows[0].id;
}

async function createAvailability(client, roomId, start, end) {
  return client.query(
    "INSERT INTO room_availabilities (room_id, start_at, end_at) VALUES ($1, $2, $3)",
    [roomId, start, end],
  );
}

async function createReservation(client, userId, roomId, start, end) {
  return client.query(
    "INSERT INTO reservations (user_id, room_id, start_at, end_at) VALUES ($1, $2, $3, $4) RETURNING id",
    [userId, roomId, start, end],
  );
}

const start = "2030-01-02T09:00:00Z";
const middle = "2030-01-02T09:30:00Z";
const end = "2030-01-02T10:00:00Z";
const later = "2030-01-02T10:30:00Z";

// 有効ユーザー間のメール重複を拒否し、論理削除後の再利用を許可する。
test("active users cannot share an email address", async () => {
  await inTransaction(async (client) => {
    const email = `${randomUUID()}@example.test`;
    await createUser(client, email);
    await assert.rejects(createUser(client, email), {
      code: "23505",
      constraint: "users_email_unique",
    });
  });
});

test("a deleted user's email address can be reused", async () => {
  await inTransaction(async (client) => {
    const email = `${randomUUID()}@example.test`;
    const id = await createUser(client, email);
    await client.query("UPDATE users SET deleted_at = now() WHERE id = $1", [id]);
    await createUser(client, email);
  });
});

// 有効会議室の名称重複と、定員のCHECK制約を確認する。
test("active rooms cannot share a name", async () => {
  await inTransaction(async (client) => {
    const name = randomUUID();
    await createRoom(client, name);
    await assert.rejects(createRoom(client, name), {
      code: "23505",
      constraint: "rooms_name_unique",
    });
  });
});

test("a deleted room's name can be reused", async () => {
  await inTransaction(async (client) => {
    const name = randomUUID();
    const id = await createRoom(client, name);
    await client.query("UPDATE rooms SET deleted_at = now() WHERE id = $1", [id]);
    await createRoom(client, name);
  });
});

test("room capacity must be positive", async () => {
  await inTransaction(async (client) => {
    await assert.rejects(
      client.query("INSERT INTO rooms (name, capacity) VALUES ($1, 0)", [randomUUID()]),
      { code: "23514", constraint: "rooms_capacity_check" },
    );
  });
});

// 利用可能時間・予約の開始と終了が正しい順序であることを確認する。
for (const [label, invalidStart, invalidEnd] of [
  ["equal", start, start],
  ["reversed", end, start],
]) {
  test(`availability rejects ${label} start and end times`, async () => {
    await inTransaction(async (client) => {
      const roomId = await createRoom(client);
      await assert.rejects(createAvailability(client, roomId, invalidStart, invalidEnd), {
        code: "23514",
        constraint: "room_availabilities_time_check",
      });
    });
  });

  test(`reservation rejects ${label} start and end times`, async () => {
    await inTransaction(async (client) => {
      const userId = await createUser(client);
      const roomId = await createRoom(client);
      await assert.rejects(createReservation(client, userId, roomId, invalidStart, invalidEnd), {
        code: "23514",
        constraint: "reservations_time_check",
      });
    });
  });
}

// 同一会議室の時間重複を拒否し、隣接時間や別室の時間帯は許可する。
test("availability rejects overlapping times in the same room", async () => {
  await inTransaction(async (client) => {
    const roomId = await createRoom(client);
    await createAvailability(client, roomId, start, end);
    await assert.rejects(createAvailability(client, roomId, middle, later), {
      code: "23P01",
      constraint: "room_availabilities_no_overlap",
    });
  });
});

test("availability permits adjacent times and overlaps in different rooms", async () => {
  await inTransaction(async (client) => {
    const roomId = await createRoom(client);
    const otherRoomId = await createRoom(client);
    await createAvailability(client, roomId, start, end);
    await createAvailability(client, roomId, end, later);
    await createAvailability(client, otherRoomId, start, end);
  });
});

test("reservations reject overlapping times in the same room", async () => {
  await inTransaction(async (client) => {
    const userId = await createUser(client);
    const roomId = await createRoom(client);
    await createReservation(client, userId, roomId, start, end);
    await assert.rejects(createReservation(client, userId, roomId, middle, later), {
      code: "23P01",
      constraint: "reservations_no_overlap",
    });
  });
});

test("reservations permit adjacent times and overlaps in different rooms", async () => {
  await inTransaction(async (client) => {
    const userId = await createUser(client);
    const roomId = await createRoom(client);
    const otherRoomId = await createRoom(client);
    await createReservation(client, userId, roomId, start, end);
    await createReservation(client, userId, roomId, end, later);
    await createReservation(client, userId, otherRoomId, start, end);
  });
});

// キャンセルで予約枠が解放され、予約履歴のある会議室を物理削除できないことを確認する。
test("canceling a reservation releases its time slot", async () => {
  await inTransaction(async (client) => {
    const userId = await createUser(client);
    const roomId = await createRoom(client);
    const reservation = await createReservation(client, userId, roomId, start, end);
    await client.query("UPDATE reservations SET status = 'CANCELED' WHERE id = $1", [
      reservation.rows[0].id,
    ]);
    await createReservation(client, userId, roomId, start, end);
  });
});

test("a room with a reservation cannot be physically deleted", async () => {
  await inTransaction(async (client) => {
    const userId = await createUser(client);
    const roomId = await createRoom(client);
    await createReservation(client, userId, roomId, start, end);
    await assert.rejects(client.query("DELETE FROM rooms WHERE id = $1", [roomId]), {
      code: "23001",
      constraint: "reservations_room_id_fkey",
    });
  });
});
