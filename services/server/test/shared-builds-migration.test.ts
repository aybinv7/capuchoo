import { PGlite } from "@electric-sql/pglite";
import { sql } from "kysely";
import { PGliteDialect } from "kysely-pglite-dialect";
import { describe, expect, it } from "vite-plus/test";
import { createDatabase, type Db } from "../src/db/database";
import { migrations } from "../src/db/migrations";

const NAME = "0015_shared_builds";
const migration = migrations[NAME]!;

async function databaseBefore(): Promise<Db> {
  const db = createDatabase(new PGliteDialect(new PGlite()));
  for (const [name, step] of Object.entries(migrations)) {
    if (name === NAME) break;
    await step.up(db as never);
  }
  return db;
}

async function appWithClashingBuilds(db: Db) {
  await sql`INSERT INTO organizations (id, name, slug, updated_at)
    VALUES ('00000000-0000-4000-8000-000000000001', 'Acme', 'acme', now())`.execute(db);
  await sql`INSERT INTO apps (id, organization_id, app_id, name, updated_at)
    VALUES ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001',
      'com.acme.app', 'Acme', now())`.execute(db);
  for (const flavour of ["dev", "staging", "prod"]) {
    await sql`INSERT INTO native_builds
      (app_id, platform, version_name, version_code, flavour, storage_key, size_bytes, checksum)
      VALUES ('00000000-0000-4000-8000-000000000002', 'android', '1.0.0', 40, ${flavour},
        ${`key-${flavour}`}, 1, ${"0".repeat(64)})`.execute(db);
  }
}

const numbers = (db: Db) =>
  sql<{ flavour: string; version_code: number }>`
    SELECT flavour, version_code FROM native_builds ORDER BY flavour
  `.execute(db);

describe(NAME, () => {
  it("runs on an app whose flavours hold the same number, and renumbers nothing", async () => {
    const db = await databaseBefore();
    await appWithClashingBuilds(db);
    const before = (await numbers(db)).rows;

    await migration.up(db as never);

    expect((await numbers(db)).rows).toEqual(before);
    const app = await sql<{ shared_builds_from: number | null }>`
      SELECT shared_builds_from FROM apps`.execute(db);
    expect(app.rows).toEqual([{ shared_builds_from: null }]);
    const shared = await sql`SELECT 1 FROM native_builds WHERE shared_code`.execute(db);
    expect(shared.rows).toEqual([]);
    await db.destroy();
  });

  it("lets the database itself refuse a shared number twice", async () => {
    const db = await databaseBefore();
    await appWithClashingBuilds(db);
    await migration.up(db as never);
    const insert = (flavour: string) =>
      sql`INSERT INTO native_builds
        (app_id, platform, version_name, version_code, flavour, storage_key, size_bytes, checksum,
          shared_code)
        VALUES ('00000000-0000-4000-8000-000000000002', 'android', '1.1.0', 41, ${flavour},
          ${`new-${flavour}`}, 1, ${"0".repeat(64)}, true)`.execute(db);
    await insert("dev");
    await expect(insert("prod")).rejects.toThrow(/native_builds_shared_code_key/);
    await db.destroy();
  });

  it("lets every phone follow the channel it is on, except one somebody moved", async () => {
    const db = await databaseBefore();
    await appWithClashingBuilds(db);
    await sql`INSERT INTO channels (id, app_id, name, environment, updated_at) VALUES
      ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000002',
        'prod', 'prod', now()),
      ('00000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000002',
        'dev', 'dev', now())`.execute(db);
    await sql`INSERT INTO devices
      (app_id, device_id, platform, channel_id, assigned_channel_id, last_seen_at, updated_at)
      VALUES
      ('00000000-0000-4000-8000-000000000002', 'follows', 'android',
        '00000000-0000-4000-8000-000000000003', NULL, now(), now()),
      ('00000000-0000-4000-8000-000000000002', 'moved', 'android',
        '00000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000004',
        now(), now())`.execute(db);

    await migration.up(db as never);

    const devices = await sql`
      SELECT device_id, followed_channel_id FROM devices ORDER BY device_id`.execute(db);
    expect(devices.rows).toEqual([
      { device_id: "follows", followed_channel_id: "00000000-0000-4000-8000-000000000003" },
      { device_id: "moved", followed_channel_id: null },
    ]);
    await db.destroy();
  });

  it("can be taken back", async () => {
    const db = await databaseBefore();
    await appWithClashingBuilds(db);
    await migration.up(db as never);
    await migration.down!(db as never);
    expect((await numbers(db)).rows).toHaveLength(3);
    await db.destroy();
  });
});
