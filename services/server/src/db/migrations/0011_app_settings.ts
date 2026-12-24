import type { Kysely } from "kysely";
import { executeStatements } from "../sql-script";

/**
 * What each remote setting is. Its values stay in `app_config`, so the `config` an update response
 * carries has them too: the default under `all` with no channel, an override under its channel.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await executeStatements(
    db,
    `
    CREATE TABLE app_settings (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      app_id uuid NOT NULL REFERENCES apps (id) ON DELETE CASCADE,
      key text NOT NULL CHECK (key ~ '^[A-Za-z_][A-Za-z0-9_.-]{0,127}$'),
      kind text NOT NULL CHECK (kind IN ('boolean', 'integer', 'choice', 'text')),
      description text NOT NULL DEFAULT '',
      minimum double precision,
      maximum double precision,
      choices jsonb,
      revision integer NOT NULL DEFAULT 1,
      updated_by uuid REFERENCES users (id) ON DELETE SET NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (app_id, key),
      CHECK (kind = 'integer' OR (minimum IS NULL AND maximum IS NULL)),
      CHECK ((kind = 'choice') = (choices IS NOT NULL))
    );
    CREATE INDEX audit_log_setting_idx ON audit_log (target_id, id DESC) WHERE target_type = 'setting';
    `,
  );
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await executeStatements(
    db,
    `
    DROP INDEX IF EXISTS audit_log_setting_idx;
    DROP TABLE IF EXISTS app_settings;
    `,
  );
}
