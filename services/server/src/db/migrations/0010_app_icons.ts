import type { Kysely } from "kysely";
import { executeStatements } from "../sql-script";

export async function up(db: Kysely<unknown>): Promise<void> {
  await executeStatements(
    db,
    `
    ALTER TABLE apps
      ADD COLUMN icon_storage_key text,
      ADD COLUMN icon_sha256 text,
      ADD COLUMN icon_content_type text,
      ADD COLUMN icon_source text;
    ALTER TABLE apps ADD CONSTRAINT apps_icon_complete CHECK (
      (icon_storage_key IS NULL AND icon_sha256 IS NULL AND icon_content_type IS NULL AND icon_source IS NULL)
      OR (icon_storage_key IS NOT NULL AND icon_sha256 IS NOT NULL AND icon_content_type IS NOT NULL
          AND icon_source IN ('dashboard', 'cli'))
    );
    `,
  );
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await executeStatements(
    db,
    `
    ALTER TABLE apps DROP CONSTRAINT IF EXISTS apps_icon_complete;
    ALTER TABLE apps
      DROP COLUMN IF EXISTS icon_storage_key,
      DROP COLUMN IF EXISTS icon_sha256,
      DROP COLUMN IF EXISTS icon_content_type,
      DROP COLUMN IF EXISTS icon_source;
    `,
  );
}
