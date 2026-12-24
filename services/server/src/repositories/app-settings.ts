import type { SettingKind, SettingShape, SettingValue, SettingValues } from "@capuchoo/core";
import type { Selectable } from "kysely";
import type { Db } from "../db/database";
import type { AppConfigTable, AppSettingsTable } from "../db/schema";

/** One typed remote setting of an app, with what every channel is served. */
export interface AppSetting extends SettingShape {
  id: string;
  key: string;
  description: string;
  values: SettingValues;
  /** Moves with every change, so a change made from an old copy is refused. */
  revision: number;
  updatedAt: Date;
  updatedBy: string | null;
}

const STORED_AS = {
  boolean: "boolean",
  integer: "number",
  choice: "string",
  text: "string",
} as const satisfies Record<SettingKind, string>;

type ValueRow = Pick<Selectable<AppConfigTable>, "key" | "channel" | "value">;

function readValue(kind: SettingKind, stored: string): SettingValue {
  if (kind === "boolean") return stored === "true";
  if (kind === "integer") return Number(stored);
  return stored;
}

function toSetting(
  row: Selectable<AppSettingsTable> & { updated_by_email: string | null },
  values: readonly ValueRow[],
): AppSetting | null {
  const own = values.filter((value) => value.key === row.key);
  const fallback = own.find((value) => value.channel === null);
  if (!fallback) return null;
  return {
    id: row.id,
    key: row.key,
    kind: row.kind,
    description: row.description,
    minimum: row.minimum,
    maximum: row.maximum,
    choices: row.choices as string[] | null,
    values: {
      default: readValue(row.kind, fallback.value),
      channels: Object.fromEntries(
        own.flatMap((value) =>
          value.channel === null ? [] : [[value.channel, readValue(row.kind, value.value)]],
        ),
      ),
    },
    revision: row.revision,
    updatedAt: new Date(row.updated_at),
    updatedBy: row.updated_by_email,
  };
}

/** The app's typed settings by key, or only the one named. */
export async function listAppSettings(db: Db, appId: string, key?: string): Promise<AppSetting[]> {
  const rows = await db
    .selectFrom("app_settings as s")
    .leftJoin("users", "users.id", "s.updated_by")
    .selectAll("s")
    .select("users.email as updated_by_email")
    .where("s.app_id", "=", appId)
    .$if(key !== undefined, (query) => query.where("s.key", "=", key ?? ""))
    .orderBy("s.key")
    .execute();
  if (rows.length === 0) return [];
  const values = await db
    .selectFrom("app_config")
    .select(["key", "channel", "value"])
    .where("app_id", "=", appId)
    .where("environment", "=", "all")
    .where(
      "key",
      "in",
      rows.map((row) => row.key),
    )
    .execute();
  return rows.flatMap((row) => toSetting(row, values) ?? []);
}

export async function findAppSetting(
  db: Db,
  appId: string,
  key: string,
): Promise<AppSetting | undefined> {
  return (await listAppSettings(db, appId, key))[0];
}

/**
 * Makes changes to one app's settings wait for each other, two creations of one key included. The
 * lock is one that devices checking in, which reference the app, do not wait for.
 */
export async function lockAppSettings(db: Db, appId: string): Promise<void> {
  await db.selectFrom("apps").select("id").where("id", "=", appId).forNoKeyUpdate().execute();
}

export async function isTypedKey(db: Db, appId: string, key: string): Promise<boolean> {
  const row = await db
    .selectFrom("app_settings")
    .select("id")
    .where("app_id", "=", appId)
    .where("key", "=", key)
    .executeTakeFirst();
  return row !== undefined;
}

export interface SettingWrite extends SettingShape {
  key: string;
  description: string;
  values: SettingValues;
}

/** Writes the setting whole, its definition and every value, and answers its id. */
export async function saveAppSetting(
  db: Db,
  appId: string,
  setting: SettingWrite,
  by: { userId: string; now: Date },
): Promise<string> {
  const definition = {
    description: setting.description,
    minimum: setting.minimum,
    maximum: setting.maximum,
    choices: setting.choices === null ? null : JSON.stringify(setting.choices),
    updated_by: by.userId,
    updated_at: by.now,
  };
  const { id } = await db
    .insertInto("app_settings")
    .values({ app_id: appId, key: setting.key, kind: setting.kind, ...definition })
    .onConflict((conflict) =>
      conflict.columns(["app_id", "key"]).doUpdateSet((eb) => ({
        ...definition,
        revision: eb("app_settings.revision", "+", 1),
      })),
    )
    .returning("id")
    .executeTakeFirstOrThrow();
  await deleteValues(db, appId, setting.key);
  const rows = [
    { channel: null, value: setting.values.default },
    ...Object.entries(setting.values.channels).map(([channel, value]) => ({ channel, value })),
  ];
  await db
    .insertInto("app_config")
    .values(
      rows.map(({ channel, value }) => ({
        app_id: appId,
        environment: "all" as const,
        channel,
        key: setting.key,
        value: String(value),
        value_type: STORED_AS[setting.kind],
        updated_at: by.now,
      })),
    )
    .execute();
  return id;
}

async function deleteValues(db: Db, appId: string, key: string): Promise<void> {
  await db.deleteFrom("app_config").where("app_id", "=", appId).where("key", "=", key).execute();
}

export async function deleteAppSetting(db: Db, appId: string, key: string): Promise<void> {
  await deleteValues(db, appId, key);
  await db.deleteFrom("app_settings").where("app_id", "=", appId).where("key", "=", key).execute();
}

export function settingHistory(db: Db, appId: string, settingId: string, limit: number) {
  return db
    .selectFrom("audit_log as a")
    .leftJoin("users", "users.id", "a.actor_user_id")
    .select([
      "a.id",
      "a.action",
      "a.details",
      "a.created_at",
      "a.actor_api_key_id",
      "users.email as actor_email",
    ])
    .where("a.app_id", "=", appId)
    .where("a.target_type", "=", "setting")
    .where("a.target_id", "=", settingId)
    .orderBy("a.id", "desc")
    .limit(limit)
    .execute();
}
