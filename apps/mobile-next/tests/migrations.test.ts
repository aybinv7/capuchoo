import { expect, test } from "vite-plus/test";
import { Kysely } from "kysely";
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

test("migration keys are numbered, so their lexical order is their run order", () => {
  const keys = Object.keys(migrations);
  expect(keys.every((key) => /^\d{3}_[a-z0-9_]+$/.test(key))).toBe(true);
  expect([...keys].sort()).toEqual(keys);
});
