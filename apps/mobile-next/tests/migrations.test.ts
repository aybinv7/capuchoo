import { expect, test } from "vite-plus/test";
import { Kysely, sql } from "kysely";
import { Migrator } from "kysely/migration";
import { createSqlJsDialect } from "@cavulsqa/mobile-db/testing";
import { migrations } from "../src/shared/database/migrations.js";
import type { Database } from "../src/shared/database/schema.js";

async function migrate(db: Kysely<Database>) {
  return new Migrator({
    db,
    provider: { getMigrations: () => Promise.resolve(migrations) },
  }).migrateToLatest();
}

test("a fresh database migrates without error", async () => {
  const db = new Kysely<Database>({ dialect: await createSqlJsDialect() });
  expect((await migrate(db)).error).toBeUndefined();
});

test("running twice is a no-op", async () => {
  const db = new Kysely<Database>({ dialect: await createSqlJsDialect() });
  await migrate(db);
  const second = await migrate(db);

  expect(second.error).toBeUndefined();
  expect(second.results ?? []).toEqual([]);
});

test("shared builds arrive on an install that has rows, and lose none of them", async () => {
  const db = new Kysely<Database>({ dialect: await createSqlJsDialect() });
  const migrator = new Migrator({
    db,
    provider: { getMigrations: () => Promise.resolve(migrations) },
  });
  expect((await migrator.migrateTo("011_device_names")).error).toBeUndefined();
  await sql`INSERT INTO account (id, endpoint, user_id, email, created_at)
    VALUES ('a', 'https://one.test', 'u', 'dev@one.test', '2026-12-26')`.execute(db);
  await sql`INSERT INTO app (account_id, id, organization_id, bundle_id, name, platform, role)
    VALUES ('a', 'app', 'o', 'com.test', 'App', 'android', 'admin')`.execute(db);
  await sql`INSERT INTO channel (account_id, id, app_id, name) VALUES ('a', 'c', 'app', 'dev')`.execute(
    db,
  );

  expect((await migrator.migrateToLatest()).error).toBeUndefined();
  expect(await db.selectFrom("app").selectAll().execute()).toMatchObject([
    { id: "app", name: "App", shared_builds_from: null },
  ]);
  expect(await db.selectFrom("channel").selectAll().execute()).toMatchObject([
    { id: "c", name: "dev", android_enabled: 1 },
  ]);
});

test("people arrive on stored sessions as unknown, and the sessions stay", async () => {
  const db = new Kysely<Database>({ dialect: await createSqlJsDialect() });
  const migrator = new Migrator({
    db,
    provider: { getMigrations: () => Promise.resolve(migrations) },
  });
  expect((await migrator.migrateTo("012_shared_builds")).error).toBeUndefined();
  await sql`INSERT INTO account (id, endpoint, user_id, email, created_at)
    VALUES ('a', 'https://one.test', 'u', 'dev@one.test', '2026-12-26')`.execute(db);
  await sql`INSERT INTO issue_session
    (account_id, app_id, issue_id, session_id, device_id, started_at, offset_ms, occurrences)
    VALUES ('a', 'app', 'i', 's', 'd', '2026-12-26', 0, 1)`.execute(db);

  expect((await migrator.migrateToLatest()).error).toBeUndefined();
  expect(await db.selectFrom("issue_session").selectAll().execute()).toMatchObject([
    { session_id: "s", attributes: null },
  ]);
  expect(await db.selectFrom("recording").select("attributes").execute()).toEqual([]);
});

test("migration keys are numbered, so their lexical order is their run order", () => {
  const keys = Object.keys(migrations);
  expect(keys.every((key) => /^\d{3}_[a-z0-9_]+$/.test(key))).toBe(true);
  expect([...keys].sort()).toEqual(keys);
});
