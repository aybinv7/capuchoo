import type { Kysely } from "kysely";
import { executeStatements } from "../sql-script";

/**
 * Public download links. A row names either one build or a channel, whose current build is looked
 * up when the link is opened. The token itself is never here: it is derived from the id and the
 * server's secret, so a copy of this table opens nothing.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await executeStatements(
    db,
    `
    CREATE TABLE share_links (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      app_id uuid NOT NULL REFERENCES apps (id) ON DELETE CASCADE,
      channel_id uuid REFERENCES channels (id) ON DELETE CASCADE,
      native_id uuid REFERENCES native_builds (id) ON DELETE CASCADE,
      created_by uuid REFERENCES users (id) ON DELETE SET NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL,
      revoked_at timestamptz,
      downloads integer NOT NULL DEFAULT 0,
      last_download_at timestamptz,
      CHECK ((channel_id IS NULL) <> (native_id IS NULL))
    );
    CREATE INDEX share_links_active_idx ON share_links (app_id, expires_at) WHERE revoked_at IS NULL;
    `,
  );
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await executeStatements(db, `DROP TABLE IF EXISTS share_links;`);
}
