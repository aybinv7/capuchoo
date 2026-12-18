import type { MigrationSet } from "@cavulsqa/mobile-db";

/**
 * Keys are ordered lexically and recorded once applied, so they are numbered and never renamed:
 * renaming one makes it run again on a database that already has it.
 *
 * Server-owned rows are keyed by `(account_id, id)` and indexed on what the screens filter by.
 */
export const migrations: MigrationSet = {
  "001_accounts": {
    up: async (db) => {
      await db.schema
        .createTable("account")
        .addColumn("id", "text", (col) => col.primaryKey())
        .addColumn("endpoint", "text", (col) => col.notNull())
        .addColumn("user_id", "text", (col) => col.notNull())
        .addColumn("email", "text", (col) => col.notNull())
        .addColumn("full_name", "text", (col) => col.notNull().defaultTo(""))
        .addColumn("instance_admin", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("needs_sign_in", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("synced_at", "text")
        .addColumn("created_at", "text", (col) => col.notNull())
        .execute();

      await db.schema
        .createTable("organization")
        .addColumn("account_id", "text", (col) =>
          col.notNull().references("account.id").onDelete("cascade"),
        )
        .addColumn("id", "text", (col) => col.notNull())
        .addColumn("name", "text", (col) => col.notNull())
        .addColumn("slug", "text", (col) => col.notNull())
        .addColumn("role", "text")
        .addPrimaryKeyConstraint("organization_pk", ["account_id", "id"])
        .execute();

      await db.schema
        .createTable("app")
        .addColumn("account_id", "text", (col) =>
          col.notNull().references("account.id").onDelete("cascade"),
        )
        .addColumn("id", "text", (col) => col.notNull())
        .addColumn("organization_id", "text", (col) => col.notNull())
        .addColumn("bundle_id", "text", (col) => col.notNull())
        .addColumn("name", "text", (col) => col.notNull())
        .addColumn("platform", "text", (col) => col.notNull())
        .addColumn("role", "text", (col) => col.notNull())
        .addColumn("prod_role", "text", (col) => col.notNull().defaultTo("admin"))
        .addColumn("icon_url", "text")
        .addColumn("channel_count", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("device_count", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("native_count", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("bundle_count", "integer", (col) => col.notNull().defaultTo(0))
        .addPrimaryKeyConstraint("app_pk", ["account_id", "id"])
        .execute();

      await db.schema
        .createIndex("app_by_organization")
        .on("app")
        .columns(["account_id", "organization_id", "name"])
        .execute();
    },
  },
  "002_catalog": {
    up: async (db) => {
      const owned = (table: string) =>
        db.schema
          .createTable(table)
          .addColumn("account_id", "text", (col) =>
            col.notNull().references("account.id").onDelete("cascade"),
          );

      await owned("channel")
        .addColumn("id", "text", (col) => col.notNull())
        .addColumn("app_id", "text", (col) => col.notNull())
        .addColumn("name", "text", (col) => col.notNull())
        .addColumn("environment", "text")
        .addColumn("kind", "text", (col) => col.notNull().defaultTo("release"))
        .addColumn("base_channel_id", "text")
        .addColumn("paused", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("current_native_id", "text")
        .addColumn("current_bundle_id", "text")
        .addColumn("updated_at", "text")
        .addColumn("devices", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("active_24h", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("on_current", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("installs_24h", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("failures_24h", "integer", (col) => col.notNull().defaultTo(0))
        .addPrimaryKeyConstraint("channel_pk", ["account_id", "id"])
        .execute();
      await db.schema
        .createIndex("channel_by_app")
        .on("channel")
        .columns(["account_id", "app_id", "name"])
        .execute();

      await owned("native_build")
        .addColumn("id", "text", (col) => col.notNull())
        .addColumn("app_id", "text", (col) => col.notNull())
        .addColumn("version_name", "text", (col) => col.notNull())
        .addColumn("version_code", "integer", (col) => col.notNull())
        .addColumn("flavour", "text")
        .addColumn("size_bytes", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("sha256", "text")
        .addColumn("signed", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("signing_cert_sha256", "text")
        .addColumn("required", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("release_notes", "text")
        .addColumn("min_sdk", "integer")
        .addColumn("uploaded_by", "text")
        .addColumn("channels", "text", (col) => col.notNull().defaultTo("[]"))
        .addColumn("created_at", "text", (col) => col.notNull())
        .addPrimaryKeyConstraint("native_build_pk", ["account_id", "id"])
        .execute();
      await db.schema
        .createIndex("native_build_by_app")
        .on("native_build")
        .columns(["account_id", "app_id", "flavour", "created_at"])
        .execute();

      await owned("bundle")
        .addColumn("id", "text", (col) => col.notNull())
        .addColumn("app_id", "text", (col) => col.notNull())
        .addColumn("version_name", "text", (col) => col.notNull())
        .addColumn("flavour", "text")
        .addColumn("size_bytes", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("sha256", "text")
        .addColumn("signed", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("min_native_version", "integer")
        .addColumn("required", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("release_notes", "text")
        .addColumn("uploaded_by", "text")
        .addColumn("channels", "text", (col) => col.notNull().defaultTo("[]"))
        .addColumn("created_at", "text", (col) => col.notNull())
        .addPrimaryKeyConstraint("bundle_pk", ["account_id", "id"])
        .execute();
      await db.schema
        .createIndex("bundle_by_app")
        .on("bundle")
        .columns(["account_id", "app_id", "flavour", "created_at"])
        .execute();

      await owned("app_stats")
        .addColumn("app_id", "text", (col) => col.notNull())
        .addColumn("days", "integer", (col) => col.notNull())
        .addColumn("checks", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("installs", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("failures", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("devices", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("active_24h", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("success_rate", "real")
        .addColumn("daily", "text", (col) => col.notNull().defaultTo("[]"))
        .addColumn("synced_at", "text", (col) => col.notNull())
        .addPrimaryKeyConstraint("app_stats_pk", ["account_id", "app_id"])
        .execute();

      await owned("channel_event")
        .addColumn("id", "integer", (col) => col.notNull())
        .addColumn("channel_id", "text", (col) => col.notNull())
        .addColumn("action", "text", (col) => col.notNull())
        .addColumn("from_version", "text")
        .addColumn("to_version", "text")
        .addColumn("to_id", "text")
        .addColumn("reason", "text")
        .addColumn("actor_email", "text")
        .addColumn("created_at", "text", (col) => col.notNull())
        .addPrimaryKeyConstraint("channel_event_pk", ["account_id", "id"])
        .execute();
      await db.schema
        .createIndex("channel_event_by_channel")
        .on("channel_event")
        .columns(["account_id", "channel_id", "id"])
        .execute();
    },
  },
  "003_downloads": {
    up: async (db) => {
      await db.schema
        .createTable("download")
        .addColumn("account_id", "text", (col) =>
          col.notNull().references("account.id").onDelete("cascade"),
        )
        .addColumn("artefact_id", "text", (col) => col.notNull())
        .addColumn("app_id", "text", (col) => col.notNull())
        .addColumn("app_name", "text", (col) => col.notNull())
        .addColumn("bundle_id", "text", (col) => col.notNull())
        .addColumn("version_name", "text", (col) => col.notNull())
        .addColumn("version_code", "integer", (col) => col.notNull())
        .addColumn("flavour", "text")
        .addColumn("expected_sha256", "text")
        .addColumn("expected_bytes", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("status", "text", (col) => col.notNull())
        .addColumn("bytes", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("error", "text")
        .addColumn("package_name", "text")
        .addColumn("signing_cert_sha256", "text")
        .addColumn("created_at", "text", (col) => col.notNull())
        .addColumn("updated_at", "text", (col) => col.notNull())
        .addPrimaryKeyConstraint("download_pk", ["account_id", "artefact_id"])
        .execute();
      await db.schema
        .createIndex("download_by_app")
        .on("download")
        .columns(["account_id", "app_id", "created_at"])
        .execute();
    },
  },
  "004_inbox": {
    up: async (db) => {
      await db.schema
        .createTable("notification")
        .addColumn("account_id", "text", (col) =>
          col.notNull().references("account.id").onDelete("cascade"),
        )
        .addColumn("id", "text", (col) => col.notNull())
        .addColumn("app_id", "text")
        .addColumn("kind", "text", (col) => col.notNull())
        .addColumn("data", "text", (col) => col.notNull().defaultTo("{}"))
        .addColumn("created_at", "text", (col) => col.notNull())
        .addColumn("read_at", "text")
        .addPrimaryKeyConstraint("notification_pk", ["account_id", "id"])
        .execute();
      await db.schema
        .createIndex("notification_by_account")
        .on("notification")
        .columns(["account_id", "created_at"])
        .execute();
    },
  },
};
