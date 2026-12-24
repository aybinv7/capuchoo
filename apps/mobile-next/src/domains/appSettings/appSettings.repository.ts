import type { Kysely } from "kysely";
import type { AppSettingTable, Database, SettingChangeTable } from "@/shared/database/schema";
import {
  fromChangeRow,
  fromSettingRow,
  type AppSetting,
  type SettingChange,
} from "./appSettings.mappers";

const CHUNK = 50;

/** Replaces an app's settings with the server's: one deleted elsewhere goes here too. */
export async function saveAppSettings(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  rows: readonly AppSettingTable[],
): Promise<void> {
  await db.transaction().execute(async (trx) => {
    await trx
      .deleteFrom("app_setting")
      .where("account_id", "=", accountId)
      .where("app_id", "=", appId)
      .execute();
    for (let i = 0; i < rows.length; i += CHUNK)
      await trx
        .insertInto("app_setting")
        .values(rows.slice(i, i + CHUNK))
        .execute();
  });
}

/** Writes the server's answer to a change, unless what is here is newer. */
export async function upsertAppSetting(db: Kysely<Database>, row: AppSettingTable): Promise<void> {
  await db
    .insertInto("app_setting")
    .values(row)
    .onConflict((oc) =>
      oc
        .columns(["account_id", "app_id", "key"])
        .doUpdateSet((eb) => ({
          kind: eb.ref("excluded.kind"),
          description: eb.ref("excluded.description"),
          minimum: eb.ref("excluded.minimum"),
          maximum: eb.ref("excluded.maximum"),
          choices: eb.ref("excluded.choices"),
          default_value: eb.ref("excluded.default_value"),
          channels: eb.ref("excluded.channels"),
          revision: eb.ref("excluded.revision"),
          updated_at: eb.ref("excluded.updated_at"),
          updated_by: eb.ref("excluded.updated_by"),
        }))
        .whereRef("app_setting.updated_at", "<=", "excluded.updated_at"),
    )
    .execute();
}

/** A deleted setting takes its history off the phone; the server's audit log keeps it. */
export async function removeAppSetting(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  key: string,
): Promise<void> {
  await db.transaction().execute(async (trx) => {
    for (const table of ["setting_change", "app_setting"] as const)
      await trx
        .deleteFrom(table)
        .where("account_id", "=", accountId)
        .where("app_id", "=", appId)
        .where("key", "=", key)
        .execute();
  });
}

export async function listAppSettings(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
): Promise<AppSetting[]> {
  const rows = await db
    .selectFrom("app_setting")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("app_id", "=", appId)
    .orderBy("key")
    .execute();
  return rows.map(fromSettingRow).filter((setting): setting is AppSetting => setting !== null);
}

/** Replaces what the phone knows of one setting's history with the server's latest lines. */
export async function saveSettingChanges(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  key: string,
  rows: readonly SettingChangeTable[],
): Promise<void> {
  await db.transaction().execute(async (trx) => {
    await trx
      .deleteFrom("setting_change")
      .where("account_id", "=", accountId)
      .where("app_id", "=", appId)
      .where("key", "=", key)
      .execute();
    if (rows.length > 0)
      await trx
        .insertInto("setting_change")
        .values([...rows])
        .execute();
  });
}

export async function listSettingChanges(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  key: string,
): Promise<SettingChange[]> {
  const rows = await db
    .selectFrom("setting_change")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("app_id", "=", appId)
    .where("key", "=", key)
    .orderBy("created_at", "desc")
    .orderBy("id", "desc")
    .execute();
  return rows.map(fromChangeRow);
}
