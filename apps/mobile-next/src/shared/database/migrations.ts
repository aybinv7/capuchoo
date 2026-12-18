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
};
