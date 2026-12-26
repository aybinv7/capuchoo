import type { Kysely } from "kysely";
import { executeStatements } from "../sql-script";

/**
 * One build for every channel. Only adds: no build is renumbered, and two flavours that both hold
 * a build 40 keep them. `shared_builds_from` is null for every existing app, so nothing changes
 * until an admin turns the setting on; it then holds the first number above every build the app
 * has, and only builds counted from there (`shared_code`) are unique across flavours.
 *
 * A promoted build reports the channel it was compiled for, so each device now remembers the one it
 * follows. A device somebody moved starts without: where it came from is not known.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await executeStatements(
    db,
    `
    ALTER TABLE apps
      ADD COLUMN shared_builds_from integer CHECK (shared_builds_from > 0);
    ALTER TABLE native_builds
      ADD COLUMN shared_code boolean NOT NULL DEFAULT false;
    CREATE UNIQUE INDEX native_builds_shared_code_key
      ON native_builds (app_id, platform, version_code) WHERE shared_code;
    ALTER TABLE devices
      ADD COLUMN followed_channel_id uuid REFERENCES channels(id) ON DELETE SET NULL;
    UPDATE devices SET followed_channel_id = channel_id
      WHERE channel_id IS NOT NULL AND assigned_channel_id IS NULL AND self_channel_id IS NULL;
    `,
  );
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await executeStatements(
    db,
    `
    ALTER TABLE devices DROP COLUMN IF EXISTS followed_channel_id;
    DROP INDEX IF EXISTS native_builds_shared_code_key;
    ALTER TABLE native_builds DROP COLUMN IF EXISTS shared_code;
    ALTER TABLE apps DROP COLUMN IF EXISTS shared_builds_from;
    `,
  );
}
