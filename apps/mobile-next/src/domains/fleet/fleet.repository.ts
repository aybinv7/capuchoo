import type { Kysely, Selectable } from "kysely";
import type { Database, DeviceEventTable, DeviceTable } from "@/shared/database/schema";

export type Device = Selectable<DeviceTable>;
export type DeviceEvent = Selectable<DeviceEventTable>;

const CHUNK = 100;

const SEARCHED = [
  "device_id",
  "custom_id",
  "device_name",
  "model",
  "model_name",
  "version_name",
] as const;

async function insertChunks<T extends "device" | "device_event">(
  db: Kysely<Database>,
  table: T,
  rows: readonly Database[T][],
): Promise<void> {
  for (let i = 0; i < rows.length; i += CHUNK)
    await db
      .insertInto(table)
      .values(rows.slice(i, i + CHUNK) as never)
      .onConflict((oc) => oc.columns(["account_id", "id"]).doNothing())
      .execute();
}

/**
 * Replaces an app's device list with the server's latest page. A device's summary, fetched by its
 * own page, survives the swap so a revisit shows it at once.
 */
export async function saveDevices(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  rows: readonly DeviceTable[],
): Promise<void> {
  await db.transaction().execute(async (trx) => {
    const kept = await trx
      .selectFrom("device")
      .select(["id", "summary"])
      .where("account_id", "=", accountId)
      .where("app_id", "=", appId)
      .where("summary", "is not", null)
      .execute();
    const summaries = new Map(kept.map((row) => [row.id, row.summary]));
    await trx
      .deleteFrom("device")
      .where("account_id", "=", accountId)
      .where("app_id", "=", appId)
      .execute();
    await insertChunks(
      trx,
      "device",
      rows.map((row) => ({ ...row, summary: row.summary ?? summaries.get(row.id) ?? null })),
    );
  });
}

/** One device's detail and its latest events, written together. */
export async function saveDeviceDetail(
  db: Kysely<Database>,
  device: DeviceTable,
  events: readonly DeviceEventTable[],
): Promise<void> {
  await db.transaction().execute(async (trx) => {
    await trx
      .insertInto("device")
      .values(device)
      .onConflict((oc) =>
        oc.columns(["account_id", "id"]).doUpdateSet((eb) => ({
          version_name: eb.ref("excluded.version_name"),
          version_builtin: eb.ref("excluded.version_builtin"),
          version_code: eb.ref("excluded.version_code"),
          version_os: eb.ref("excluded.version_os"),
          channel_id: eb.ref("excluded.channel_id"),
          channel_name: eb.ref("excluded.channel_name"),
          device_name: eb.ref("excluded.device_name"),
          manufacturer: eb.ref("excluded.manufacturer"),
          model: eb.ref("excluded.model"),
          model_name: eb.ref("excluded.model_name"),
          attributes: eb.ref("excluded.attributes"),
          summary: eb.ref("excluded.summary"),
          last_seen_at: eb.ref("excluded.last_seen_at"),
        })),
      )
      .execute();
    await trx
      .deleteFrom("device_event")
      .where("account_id", "=", device.account_id)
      .where("device_uuid", "=", device.id)
      .where("device_label", "is", null)
      .execute();
    await insertChunks(trx, "device_event", events);
  });
}

/**
 * Replaces the app-wide feed. An event a device page already holds is the same row: it gains the
 * feed's device label rather than being written twice, and a device page's own sync keeps it.
 */
export async function saveActivity(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  events: readonly DeviceEventTable[],
): Promise<void> {
  await db.transaction().execute(async (trx) => {
    await trx
      .deleteFrom("device_event")
      .where("account_id", "=", accountId)
      .where("app_id", "=", appId)
      .where("device_label", "is not", null)
      .execute();
    for (let i = 0; i < events.length; i += CHUNK)
      await trx
        .insertInto("device_event")
        .values(events.slice(i, i + CHUNK))
        .onConflict((oc) =>
          oc
            .columns(["account_id", "id"])
            .doUpdateSet((eb) => ({ device_label: eb.ref("excluded.device_label") })),
        )
        .execute();
  });
}

/** Devices of an app, most recently seen first; `term` matches any name the device carries. */
export function listDevices(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  term = "",
): Promise<Device[]> {
  let query = db
    .selectFrom("device")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("app_id", "=", appId);
  const needle = term.trim();
  if (needle) {
    const like = `%${needle}%`;
    query = query.where((eb) => eb.or(SEARCHED.map((column) => eb(column, "like", like))));
  }
  return query.orderBy("last_seen_at", "desc").limit(500).execute();
}

export function findDevice(
  db: Kysely<Database>,
  accountId: string,
  deviceId: string,
): Promise<Device | undefined> {
  return db
    .selectFrom("device")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("id", "=", deviceId)
    .executeTakeFirst();
}

export function listDeviceEvents(
  db: Kysely<Database>,
  accountId: string,
  deviceId: string,
  limit = 100,
): Promise<DeviceEvent[]> {
  return db
    .selectFrom("device_event")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("device_uuid", "=", deviceId)
    .orderBy("created_at", "desc")
    .limit(limit)
    .execute();
}

/** The app-wide feed, newest first. */
export function listActivity(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  limit = 100,
): Promise<DeviceEvent[]> {
  return db
    .selectFrom("device_event")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("app_id", "=", appId)
    .where("device_label", "is not", null)
    .orderBy("created_at", "desc")
    .limit(limit)
    .execute();
}
