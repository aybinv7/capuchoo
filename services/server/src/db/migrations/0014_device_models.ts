import type { Kysely } from "kysely";
import { executeStatements } from "../sql-script";

/** What each model code is sold as, refreshed from a public list; see services/device-models. */
export async function up(db: Kysely<unknown>): Promise<void> {
  await executeStatements(
    db,
    `
    CREATE TABLE device_models (
      model text NOT NULL,
      maker text NOT NULL DEFAULT '',
      name text NOT NULL,
      PRIMARY KEY (model, maker)
    );
    CREATE TABLE device_catalogue (
      source text PRIMARY KEY,
      etag text,
      checked_at timestamptz NOT NULL
    );
    `,
  );
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await executeStatements(
    db,
    `
    DROP TABLE IF EXISTS device_catalogue;
    DROP TABLE IF EXISTS device_models;
    `,
  );
}
