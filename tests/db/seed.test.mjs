import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import test from "node:test";
import bcrypt from "bcrypt";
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

const projectRoot = fileURLToPath(new URL("../..", import.meta.url));
const tsxCli = fileURLToPath(new URL("../../node_modules/tsx/dist/cli.mjs", import.meta.url));

function runSeed(email, password) {
  return spawnSync(process.execPath, [tsxCli, "prisma/seed.ts"], {
    cwd: projectRoot,
    encoding: "utf8",
    env: {
      ...process.env,
      DATABASE_URL: connectionString,
      INITIAL_ADMIN_NAME: "Seed test administrator",
      INITIAL_ADMIN_EMAIL: email,
      INITIAL_ADMIN_PASSWORD: password,
    },
    timeout: 30_000,
  });
}

async function withClient(run) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    const result = await client.query("SELECT current_database() AS name");
    assert.equal(result.rows[0].name, databaseName);
    await run(client);
  } finally {
    await client.end();
  }
}

// 初回作成後の再実行で重複せず、既存パスワードも変わらないことを確認する。
test("seed creates one ADMIN and preserves it when rerun", async () => {
  const email = `seed-${randomUUID()}@example.test`;
  const originalPassword = "SeedOnlyPass123";
  const updatedPassword = "DifferentPassword456";

  await withClient(async (client) => {
    try {
      const firstRun = runSeed(email, originalPassword);
      assert.equal(firstRun.status, 0, firstRun.stderr || firstRun.stdout);
      assert.match(firstRun.stdout, /初期管理者を作成しました/);

      const first = await client.query(
        "SELECT role, password_hash, is_initial_admin FROM users WHERE email = $1 AND deleted_at IS NULL",
        [email],
      );
      assert.equal(first.rowCount, 1);
      assert.equal(first.rows[0].role, "ADMIN");
      assert.equal(first.rows[0].is_initial_admin, true);
      assert.equal(await bcrypt.compare(originalPassword, first.rows[0].password_hash), true);

      const secondRun = runSeed(email, updatedPassword);
      assert.equal(secondRun.status, 0, secondRun.stderr || secondRun.stdout);
      assert.match(secondRun.stdout, /既に存在するため/);

      const second = await client.query(
        "SELECT role, password_hash, is_initial_admin FROM users WHERE email = $1 AND deleted_at IS NULL",
        [email],
      );
      assert.equal(second.rowCount, 1);
      assert.equal(second.rows[0].role, "ADMIN");
      assert.equal(second.rows[0].is_initial_admin, true);
      assert.equal(second.rows[0].password_hash, first.rows[0].password_hash);
      assert.equal(await bcrypt.compare(updatedPassword, second.rows[0].password_hash), false);
    } finally {
      await client.query("DELETE FROM users WHERE email = $1", [email]);
    }
  });
});

// 同じメールアドレスのUSERをADMINへ昇格させないことを確認する。
test("seed refuses to promote an existing USER", async () => {
  const email = `seed-user-${randomUUID()}@example.test`;

  await withClient(async (client) => {
    try {
      await client.query(
        "INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'USER')",
        ["Existing user", email, "test-hash"],
      );

      const result = runSeed(email, "SeedOnlyPass123");
      assert.notEqual(result.status, 0);
      assert.match(result.stdout + result.stderr, /一般ユーザーに使用されています/);

      const user = await client.query("SELECT role FROM users WHERE email = $1", [email]);
      assert.equal(user.rowCount, 1);
      assert.equal(user.rows[0].role, "USER");
    } finally {
      await client.query("DELETE FROM users WHERE email = $1", [email]);
    }
  });
});

// 文字数・文字種・bcryptのバイト上限を満たさないパスワードを拒否する。
for (const [description, password, expectedMessage] of [
  ["short passwords", "weak", /8文字以上/],
  ["passwords missing required character classes", "seedpassword123", /英大文字/],
  ["passwords over bcrypt's byte limit", `${"A".repeat(71)}a1`, /72バイト以内/],
]) {
  test(`seed rejects ${description}`, async () => {
    const email = `seed-invalid-${randomUUID()}@example.test`;

    await withClient(async (client) => {
      const result = runSeed(email, password);
      assert.notEqual(result.status, 0);
      assert.match(result.stdout + result.stderr, expectedMessage);

      const user = await client.query("SELECT id FROM users WHERE email = $1", [email]);
      assert.equal(user.rowCount, 0);
    });
  });
}
