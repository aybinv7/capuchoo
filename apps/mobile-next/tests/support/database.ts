import { Kysely } from "kysely";
import { Migrator } from "kysely/migration";
import { createSqlJsDialect } from "@cavulsqa/mobile-db/testing";
import { migrations } from "../../src/shared/database/migrations.js";
import type { Database } from "../../src/shared/database/schema.js";

export async function migratedDatabase(): Promise<Kysely<Database>> {
  const db = new Kysely<Database>({ dialect: await createSqlJsDialect() });
  const result = await new Migrator({
    db,
    provider: { getMigrations: () => Promise.resolve(migrations) },
  }).migrateToLatest();
  if (result.error) throw result.error;
  return db;
}
