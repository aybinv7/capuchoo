import type { Kysely, Selectable } from "kysely";
import type { ServerRecordingRule } from "@/shared/api/recording";
import type { Database, RecordingRuleTable } from "@/shared/database/schema";

export type RecordingRule = Selectable<RecordingRuleTable>;

export function toRecordingRule(
  accountId: string,
  appId: string,
  row: ServerRecordingRule,
): RecordingRuleTable {
  return {
    account_id: accountId,
    id: row.id,
    app_id: appId,
    scope: row.scope,
    channel_id: row.channel_id,
    device_uuid: row.device_uuid,
    policy: JSON.stringify(row.policy ?? {}),
    live_until: row.live_until,
    updated_at: row.updated_at,
  };
}

/** Replaces an app's rules with the server's: a rule removed on the dashboard goes here too. */
export async function saveRecordingRules(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  rows: readonly RecordingRuleTable[],
): Promise<void> {
  await db.transaction().execute(async (trx) => {
    await trx
      .deleteFrom("recording_rule")
      .where("account_id", "=", accountId)
      .where("app_id", "=", appId)
      .execute();
    if (rows.length > 0)
      await trx
        .insertInto("recording_rule")
        .values([...rows])
        .execute();
  });
}

export async function upsertRecordingRule(
  db: Kysely<Database>,
  row: RecordingRuleTable,
): Promise<void> {
  await db
    .insertInto("recording_rule")
    .values(row)
    .onConflict((oc) =>
      oc.columns(["account_id", "id"]).doUpdateSet((eb) => ({
        policy: eb.ref("excluded.policy"),
        live_until: eb.ref("excluded.live_until"),
        updated_at: eb.ref("excluded.updated_at"),
      })),
    )
    .execute();
}

export async function removeRecordingRule(
  db: Kysely<Database>,
  accountId: string,
  ruleId: string,
): Promise<void> {
  await db
    .deleteFrom("recording_rule")
    .where("account_id", "=", accountId)
    .where("id", "=", ruleId)
    .execute();
}

/** An app's rules with the name of the channel or device each one targets, app rule first. */
export function listRecordingRules(db: Kysely<Database>, accountId: string, appId: string) {
  return db
    .selectFrom("recording_rule as rule")
    .leftJoin("channel", (join) =>
      join
        .onRef("channel.account_id", "=", "rule.account_id")
        .onRef("channel.id", "=", "rule.channel_id"),
    )
    .leftJoin("device", (join) =>
      join
        .onRef("device.account_id", "=", "rule.account_id")
        .onRef("device.id", "=", "rule.device_uuid"),
    )
    .selectAll("rule")
    .select([
      "channel.name as channel_name",
      "device.custom_id as device_custom_id",
      "device.device_name as device_name",
      "device.manufacturer as device_manufacturer",
      "device.model as device_model",
      "device.model_name as device_model_name",
    ])
    .where("rule.account_id", "=", accountId)
    .where("rule.app_id", "=", appId)
    .orderBy("rule.scope")
    .orderBy("rule.updated_at", "desc")
    .execute();
}

export type RecordingRuleRow = Awaited<ReturnType<typeof listRecordingRules>>[number];
