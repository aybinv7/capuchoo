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
  "005_insights": {
    up: async (db) => {
      const owned = (name: string) =>
        db.schema
          .createTable(name)
          .addColumn("account_id", "text", (col) =>
            col.notNull().references("account.id").onDelete("cascade"),
          )
          .addColumn("app_id", "text", (col) => col.notNull());

      await owned("recording_stats")
        .addColumn("days", "integer", (col) => col.notNull())
        .addColumn("sessions", "integer", (col) => col.notNull())
        .addColumn("error_sessions", "integer", (col) => col.notNull())
        .addColumn("reports", "integer", (col) => col.notNull())
        .addColumn("devices", "integer", (col) => col.notNull())
        .addColumn("live_now", "integer", (col) => col.notNull())
        .addColumn("error_rate", "real")
        .addColumn("avg_duration_ms", "integer")
        .addColumn("issues_open", "integer", (col) => col.notNull())
        .addColumn("issues_regressed", "integer", (col) => col.notNull())
        .addColumn("issues_new", "integer", (col) => col.notNull())
        .addColumn("recorders_total", "integer", (col) => col.notNull())
        .addColumn("recorders_online", "integer", (col) => col.notNull())
        .addColumn("daily", "text", (col) => col.notNull().defaultTo("[]"))
        .addColumn("versions", "text", (col) => col.notNull().defaultTo("[]"))
        .addColumn("synced_at", "text", (col) => col.notNull())
        .addPrimaryKeyConstraint("recording_stats_pk", ["account_id", "app_id"])
        .execute();

      await owned("issue")
        .addColumn("id", "text", (col) => col.notNull())
        .addColumn("message", "text", (col) => col.notNull())
        .addColumn("frame", "text")
        .addColumn("status", "text", (col) => col.notNull())
        .addColumn("occurrences", "integer", (col) => col.notNull())
        .addColumn("sessions", "integer", (col) => col.notNull())
        .addColumn("devices", "integer", (col) => col.notNull())
        .addColumn("first_version", "text")
        .addColumn("last_version", "text")
        .addColumn("first_seen", "text", (col) => col.notNull())
        .addColumn("last_seen", "text", (col) => col.notNull())
        .addColumn("resolved_at", "text")
        .addPrimaryKeyConstraint("issue_pk", ["account_id", "id"])
        .execute();
      await db.schema
        .createIndex("issue_by_app")
        .on("issue")
        .columns(["account_id", "app_id", "last_seen"])
        .execute();

      await owned("recording")
        .addColumn("id", "text", (col) => col.notNull())
        .addColumn("device_id", "text", (col) => col.notNull())
        .addColumn("platform", "text", (col) => col.notNull())
        .addColumn("version_name", "text")
        .addColumn("version_code", "integer")
        .addColumn("channel", "text")
        .addColumn("start", "text", (col) => col.notNull())
        .addColumn("note", "text")
        .addColumn("device", "text", (col) => col.notNull().defaultTo("{}"))
        .addColumn("started_at", "text", (col) => col.notNull())
        .addColumn("ended_at", "text", (col) => col.notNull())
        .addColumn("duration_ms", "integer", (col) => col.notNull())
        .addColumn("segment_count", "integer", (col) => col.notNull())
        .addColumn("size_bytes", "integer", (col) => col.notNull())
        .addColumn("error_count", "integer", (col) => col.notNull())
        .addColumn("finished", "integer", (col) => col.notNull())
        .addColumn("live", "integer", (col) => col.notNull())
        .addPrimaryKeyConstraint("recording_pk", ["account_id", "id"])
        .execute();
      await db.schema
        .createIndex("recording_by_app")
        .on("recording")
        .columns(["account_id", "app_id", "started_at"])
        .execute();

      await owned("issue_session")
        .addColumn("issue_id", "text", (col) => col.notNull())
        .addColumn("session_id", "text", (col) => col.notNull())
        .addColumn("device_id", "text", (col) => col.notNull())
        .addColumn("version_name", "text")
        .addColumn("note", "text")
        .addColumn("started_at", "text", (col) => col.notNull())
        .addColumn("offset_ms", "integer", (col) => col.notNull())
        .addColumn("occurrences", "integer", (col) => col.notNull())
        .addPrimaryKeyConstraint("issue_session_pk", ["account_id", "issue_id", "session_id"])
        .execute();
    },
  },
  "006_recording_device": {
    up: async (db) => {
      await db.schema
        .alterTable("recording")
        .addColumn("device_uuid", "text", (col) => col.notNull().defaultTo(""))
        .execute();
    },
  },
  "007_fleet_and_builds": {
    up: async (db) => {
      const owned = (name: string) =>
        db.schema
          .createTable(name)
          .addColumn("account_id", "text", (col) =>
            col.notNull().references("account.id").onDelete("cascade"),
          );

      await db.schema
        .alterTable("app_stats")
        .addColumn("versions", "text", (col) => col.notNull().defaultTo("[]"))
        .execute();

      await owned("device")
        .addColumn("id", "text", (col) => col.notNull())
        .addColumn("app_id", "text", (col) => col.notNull())
        .addColumn("device_id", "text", (col) => col.notNull())
        .addColumn("custom_id", "text")
        .addColumn("platform", "text", (col) => col.notNull())
        .addColumn("is_emulator", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("version_name", "text")
        .addColumn("version_builtin", "text")
        .addColumn("version_code", "integer")
        .addColumn("version_os", "text")
        .addColumn("channel_id", "text")
        .addColumn("channel_name", "text")
        .addColumn("device_name", "text")
        .addColumn("manufacturer", "text")
        .addColumn("model", "text")
        .addColumn("attributes", "text", (col) => col.notNull().defaultTo("{}"))
        .addColumn("summary", "text")
        .addColumn("last_seen_at", "text", (col) => col.notNull())
        .addColumn("created_at", "text", (col) => col.notNull())
        .addPrimaryKeyConstraint("device_pk", ["account_id", "id"])
        .execute();
      await db.schema
        .createIndex("device_by_app")
        .on("device")
        .columns(["account_id", "app_id", "last_seen_at"])
        .execute();

      await owned("device_event")
        .addColumn("id", "text", (col) => col.notNull())
        .addColumn("app_id", "text", (col) => col.notNull())
        .addColumn("device_uuid", "text", (col) => col.notNull())
        .addColumn("device_label", "text")
        .addColumn("kind", "text", (col) => col.notNull())
        .addColumn("action", "text", (col) => col.notNull())
        .addColumn("category", "text", (col) => col.notNull())
        .addColumn("status", "text")
        .addColumn("version_from", "text")
        .addColumn("version_to", "text")
        .addColumn("error", "text")
        .addColumn("created_at", "text", (col) => col.notNull())
        .addPrimaryKeyConstraint("device_event_pk", ["account_id", "id"])
        .execute();
      await db.schema
        .createIndex("device_event_by_device")
        .on("device_event")
        .columns(["account_id", "device_uuid", "created_at"])
        .execute();
      await db.schema
        .createIndex("device_event_by_app")
        .on("device_event")
        .columns(["account_id", "app_id", "created_at"])
        .execute();

      await owned("build")
        .addColumn("id", "text", (col) => col.notNull())
        .addColumn("app_id", "text", (col) => col.notNull())
        .addColumn("kind", "text", (col) => col.notNull())
        .addColumn("status", "text", (col) => col.notNull())
        .addColumn("source", "text", (col) => col.notNull())
        .addColumn("title", "text")
        .addColumn("trigger", "text")
        .addColumn("workflow", "text")
        .addColumn("version_name", "text")
        .addColumn("version_code", "integer")
        .addColumn("flavour", "text")
        .addColumn("commit_sha", "text")
        .addColumn("ref", "text")
        .addColumn("pipeline_url", "text")
        .addColumn("actor_email", "text")
        .addColumn("bundle_id", "text")
        .addColumn("native_id", "text")
        .addColumn("error", "text")
        .addColumn("channels", "text", (col) => col.notNull().defaultTo("[]"))
        .addColumn("child_count", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("detail", "text")
        .addColumn("started_at", "text")
        .addColumn("finished_at", "text")
        .addColumn("created_at", "text", (col) => col.notNull())
        .addPrimaryKeyConstraint("build_pk", ["account_id", "id"])
        .execute();
      await db.schema
        .createIndex("build_by_app")
        .on("build")
        .columns(["account_id", "app_id", "created_at"])
        .execute();
    },
  },
  "008_recording_rules": {
    up: async (db) => {
      await db.schema
        .createTable("recording_rule")
        .addColumn("account_id", "text", (col) =>
          col.notNull().references("account.id").onDelete("cascade"),
        )
        .addColumn("id", "text", (col) => col.notNull())
        .addColumn("app_id", "text", (col) => col.notNull())
        .addColumn("scope", "text", (col) => col.notNull())
        .addColumn("channel_id", "text")
        .addColumn("device_uuid", "text")
        .addColumn("policy", "text", (col) => col.notNull().defaultTo("{}"))
        .addColumn("live_until", "text")
        .addColumn("updated_at", "text", (col) => col.notNull())
        .addPrimaryKeyConstraint("recording_rule_pk", ["account_id", "id"])
        .execute();
      await db.schema
        .createIndex("recording_rule_by_app")
        .on("recording_rule")
        .columns(["account_id", "app_id"])
        .execute();
    },
  },
  "009_share_links": {
    up: async (db) => {
      await db.schema
        .createTable("share_link")
        .addColumn("account_id", "text", (col) =>
          col.notNull().references("account.id").onDelete("cascade"),
        )
        .addColumn("id", "text", (col) => col.notNull())
        .addColumn("app_id", "text", (col) => col.notNull())
        .addColumn("url", "text")
        .addColumn("target", "text", (col) => col.notNull())
        .addColumn("channel_id", "text")
        .addColumn("channel_name", "text")
        .addColumn("native_id", "text")
        .addColumn("version_name", "text")
        .addColumn("version_code", "integer")
        .addColumn("environment", "text")
        .addColumn("created_by", "text")
        .addColumn("created_at", "text", (col) => col.notNull())
        .addColumn("expires_at", "text", (col) => col.notNull())
        .addColumn("downloads", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("last_download_at", "text")
        .addPrimaryKeyConstraint("share_link_pk", ["account_id", "id"])
        .execute();
      await db.schema
        .createIndex("share_link_by_app")
        .on("share_link")
        .columns(["account_id", "app_id", "created_at"])
        .execute();
    },
  },
  "010_app_settings": {
    up: async (db) => {
      const owned = (name: string) =>
        db.schema
          .createTable(name)
          .addColumn("account_id", "text", (col) =>
            col.notNull().references("account.id").onDelete("cascade"),
          );

      await owned("app_setting")
        .addColumn("app_id", "text", (col) => col.notNull())
        .addColumn("key", "text", (col) => col.notNull())
        .addColumn("kind", "text", (col) => col.notNull())
        .addColumn("description", "text", (col) => col.notNull().defaultTo(""))
        .addColumn("minimum", "integer")
        .addColumn("maximum", "integer")
        .addColumn("choices", "text")
        .addColumn("default_value", "text", (col) => col.notNull())
        .addColumn("channels", "text", (col) => col.notNull().defaultTo("{}"))
        .addColumn("revision", "integer", (col) => col.notNull())
        .addColumn("updated_at", "text", (col) => col.notNull())
        .addColumn("updated_by", "text")
        .addPrimaryKeyConstraint("app_setting_pk", ["account_id", "app_id", "key"])
        .execute();

      await owned("setting_change")
        .addColumn("id", "text", (col) => col.notNull())
        .addColumn("app_id", "text", (col) => col.notNull())
        .addColumn("key", "text", (col) => col.notNull())
        .addColumn("action", "text", (col) => col.notNull())
        .addColumn("details", "text", (col) => col.notNull().defaultTo("{}"))
        .addColumn("actor", "text")
        .addColumn("with_key", "integer", (col) => col.notNull().defaultTo(0))
        .addColumn("created_at", "text", (col) => col.notNull())
        .addPrimaryKeyConstraint("setting_change_pk", ["account_id", "id"])
        .execute();
      await db.schema
        .createIndex("setting_change_by_setting")
        .on("setting_change")
        .columns(["account_id", "app_id", "key", "created_at"])
        .execute();
    },
  },
  "011_device_names": {
    up: async (db) => {
      await db.schema.alterTable("device").addColumn("model_name", "text").execute();
      await db.schema.alterTable("issue_session").addColumn("device_label", "text").execute();
    },
  },
  "012_shared_builds": {
    up: async (db) => {
      await db.schema.alterTable("app").addColumn("shared_builds_from", "integer").execute();
      await db.schema
        .alterTable("channel")
        .addColumn("android_enabled", "integer", (col) => col.notNull().defaultTo(1))
        .execute();
    },
  },
  "013_session_people": {
    up: async (db) => {
      await db.schema.alterTable("recording").addColumn("attributes", "text").execute();
      await db.schema.alterTable("issue_session").addColumn("attributes", "text").execute();
    },
  },
};
