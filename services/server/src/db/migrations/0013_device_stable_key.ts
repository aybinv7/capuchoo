import type { Kysely } from "kysely";
import { executeStatements } from "../sql-script";

/** One phone is one device: the key its installs share, unique within an app. */
export async function up(db: Kysely<unknown>): Promise<void> {
  await executeStatements(
    db,
    `
    ALTER TABLE devices ADD COLUMN stable_key text CHECK (stable_key ~ '^[0-9a-f]{64}$');
    CREATE UNIQUE INDEX devices_stable_key_idx ON devices (app_id, stable_key) WHERE stable_key IS NOT NULL;
    `,
  );
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await executeStatements(db, `ALTER TABLE devices DROP COLUMN IF EXISTS stable_key;`);
}
