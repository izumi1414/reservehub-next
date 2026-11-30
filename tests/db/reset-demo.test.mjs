import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import bcrypt from "bcrypt";
import pg from "pg";

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString) {
  throw new Error("TEST_DATABASE_URL must point to a dedicated test database");
}

const baseUrl = new URL(connectionString);
if (!["postgres:", "postgresql:"].includes(baseUrl.protocol) || !decodeURIComponent(baseUrl.pathname.slice(1)).endsWith("_test")) {
  throw new Error("TEST_DATABASE_URL must point to a PostgreSQL database whose name ends in _test");
}

const projectRoot = fileURLToPath(new URL("../..", import.meta.url));
const tsxCli = fileURLToPath(new URL("../../node_modules/tsx/dist/cli.mjs", import.meta.url));
const migrationsDir = fileURLToPath(new URL("../../prisma/migrations/", import.meta.url));

function urlFor(databaseName) {
  const url = new URL(connectionString);
  url.pathname = `/${databaseName}`;
  return url.toString();
}

function runReset(databaseUrl, extraEnv = {}) {
  return spawnSync(process.execPath, [tsxCli, "prisma/reset-demo.ts"], {
    cwd: projectRoot,
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: databaseUrl, DEMO_RESET_ENABLED: "true", ...extraEnv },
    timeout: 60_000,
  });
}

// 全データを入れ替えるため、他のDBテストと干渉しないよう専用の一時DBで検証する。
async function withTemporaryDatabase(run) {
  const databaseName = `reservehub_reset_${randomBytes(6).toString("hex")}_test`;
  const admin = new pg.Client({ connectionString });
  await admin.connect();
  await admin.query(`CREATE DATABASE "${databaseName}"`);

  const client = new pg.Client({ connectionString: urlFor(databaseName) });
  try {
    await client.connect();
    for (const directory of readdirSync(migrationsDir).filter((name) => /^\d+_/.test(name)).sort()) {
      await client.query(readFileSync(`${migrationsDir}${directory}/migration.sql`, "utf8"));
    }
    await run(client, urlFor(databaseName));
  } finally {
    await client.end();
    await admin.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
    await admin.end();
  }
}

async function insertUser(client, { name, email, role = "USER", initial = false }) {
  const result = await client.query(
    "INSERT INTO users (name, email, password_hash, role, is_initial_admin) VALUES ($1, $2, $3, $4, $5) RETURNING id",
    [name, email, await bcrypt.hash("Whatever123", 4), role, initial],
  );
  return result.rows[0].id;
}

test("reset-demo refuses to run unless explicitly enabled", async () => {
  await withTemporaryDatabase(async (client, databaseUrl) => {
    await insertUser(client, { name: "Initial", email: "initial@example.test", role: "ADMIN", initial: true });
    const visitorId = await insertUser(client, { name: "Visitor", email: "visitor@example.test" });

    const result = runReset(databaseUrl, { DEMO_RESET_ENABLED: "" });
    assert.notEqual(result.status, 0);
    assert.match(result.stdout + result.stderr, /DEMO_RESET_ENABLED/);

    const visitor = await client.query("SELECT id FROM users WHERE id = $1", [visitorId]);
    assert.equal(visitor.rowCount, 1);
  });
});

test("reset-demo refuses to run without an initial administrator", async () => {
  await withTemporaryDatabase(async (client, databaseUrl) => {
    await insertUser(client, { name: "Visitor", email: "visitor@example.test" });

    const result = runReset(databaseUrl);
    assert.notEqual(result.status, 0);
    assert.match(result.stdout + result.stderr, /初期管理者が存在しません/);

    const users = await client.query("SELECT id FROM users");
    assert.equal(users.rowCount, 1);
  });
});

test("reset-demo restores demo data, removes visitor data and keeps the initial administrator", async () => {
  await withTemporaryDatabase(async (client, databaseUrl) => {
    const initialId = await insertUser(client, {
      name: "Initial",
      email: "initial@example.test",
      role: "ADMIN",
      initial: true,
    });
    await client.query("INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, 'initial-session', now() + interval '1 day')", [
      initialId,
    ]);

    const first = runReset(databaseUrl);
    assert.equal(first.status, 0, first.stderr || first.stdout);

    // 訪問者による変更（パスワード変更・昇格・登録・予約）を再現する。
    const demoUser = await client.query("SELECT id FROM users WHERE email = 'demo-user@example.com'");
    const visitorId = await insertUser(client, { name: "Visitor", email: "visitor@example.test", role: "ADMIN" });
    await client.query("UPDATE users SET role = 'ADMIN', password_hash = $1 WHERE id = $2", [
      await bcrypt.hash("ChangedByVisitor1", 4),
      demoUser.rows[0].id,
    ]);
    await client.query("UPDATE users SET role = 'USER' WHERE email = 'demo-admin@example.com'");
    await client.query("INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, 'visitor-session', now() + interval '1 day')", [
      visitorId,
    ]);
    await client.query("INSERT INTO rooms (name, capacity) VALUES ('Visitor room', 2)");

    const second = runReset(databaseUrl);
    assert.equal(second.status, 0, second.stderr || second.stdout);

    const users = await client.query("SELECT email, role, is_initial_admin, password_hash FROM users ORDER BY email");
    assert.deepEqual(
      users.rows.map((row) => [row.email, row.role, row.is_initial_admin]),
      [
        ["demo-admin@example.com", "ADMIN", false],
        ["demo-user@example.com", "USER", false],
        ["initial@example.test", "ADMIN", true],
      ],
    );
    const hashes = Object.fromEntries(users.rows.map((row) => [row.email, row.password_hash]));
    assert.equal(await bcrypt.compare("DemoAdmin123", hashes["demo-admin@example.com"]), true);
    assert.equal(await bcrypt.compare("DemoUser123", hashes["demo-user@example.com"]), true);
    assert.equal(await bcrypt.compare("Whatever123", hashes["initial@example.test"]), true);

    const sessions = await client.query("SELECT token_hash FROM sessions");
    assert.deepEqual(sessions.rows.map((row) => row.token_hash), ["initial-session"]);

    const rooms = await client.query("SELECT name FROM rooms ORDER BY name");
    assert.deepEqual(rooms.rows.map((row) => row.name).sort(), ["会議室A", "会議室B", "大会議室"].sort());

    const availabilities = await client.query("SELECT count(*)::int AS count FROM room_availabilities");
    assert.equal(availabilities.rows[0].count, 3 * 15);

    const statuses = await client.query("SELECT status::text AS status, count(*)::int AS count FROM reservations GROUP BY 1 ORDER BY 1");
    assert.deepEqual(
      statuses.rows.map((row) => [row.status, row.count]),
      [
        ["CANCELED", 1],
        ["COMPLETED", 1],
        ["RESERVED", 3],
      ],
    );
  });
});
