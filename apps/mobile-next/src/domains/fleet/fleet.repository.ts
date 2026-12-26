import { sql, type Kysely, type Selectable, type SqlBool } from "kysely";
import type { Database, DeviceEventTable, DeviceTable } from "@/shared/database/schema";
import { matchesDevice, type DeviceFilter } from "./deviceFilter";

export type Device = Selectable<DeviceTable>;
export type DeviceEvent = Selectable<DeviceEventTable>;

const CHUNK = 100;
const FEED_DAYS = 30;
const DAY_MS = 86_400_000;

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
 * Replaces what a page of the server's device list answers for: the devices its `filter` covers
 * and, when more exist than the page holds (`complete` false), only those as recent as its last
 * row. Everything else stays, so a narrowed list never empties the full one. A device's summary,
 * fetched by its own page, survives the swap so a revisit shows it at once.
 */
export async function saveDevices(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  rows: readonly DeviceTable[],
  { filter = {}, complete = true }: { filter?: DeviceFilter; complete?: boolean } = {},
): Promise<void> {
  const oldest = complete ? null : (rows.at(-1)?.last_seen_at ?? null);
  await db.transaction().execute(async (trx) => {
    const kept = await trx
      .selectFrom("device")
      .select(["id", "summary"])
      .where("account_id", "=", accountId)
      .where("app_id", "=", appId)
      .where("summary", "is not", null)
      .execute();
    const summaries = new Map(kept.map((row) => [row.id, row.summary]));
    let answered = trx
      .deleteFrom("device")
      .where("account_id", "=", accountId)
      .where("app_id", "=", appId)
      .where(matchesDevice(filter));
    if (oldest) answered = answered.where("last_seen_at", ">=", oldest);
    await answered.execute();
    for (let i = 0; i < rows.length; i += CHUNK) {
      const ids = rows.slice(i, i + CHUNK).map((row) => row.id);
      await trx
        .deleteFrom("device")
        .where("account_id", "=", accountId)
        .where("id", "in", ids)
        .execute();
    }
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

export interface ActivityPage {
  /** The one category the page was asked for; null when it holds them all. */
  category?: string | null;
  /** False when the server has older events than the page's last. */
  complete?: boolean;
  now?: number;
}

/**
 * Replaces what a page of the app-wide feed answers for: its category, back to its last event when
 * older ones exist. Those older ones stay, up to a month. An event a device page already holds is
 * the same row: it gains the feed's device label rather than being written twice, and a device
 * page's own sync keeps it.
 */
export async function saveActivity(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  events: readonly DeviceEventTable[],
  { category = null, complete = true, now = Date.now() }: ActivityPage = {},
): Promise<void> {
  const oldest = complete ? null : (events.at(-1)?.created_at ?? null);
  const expired = new Date(now - FEED_DAYS * DAY_MS).toISOString();
  await db.transaction().execute(async (trx) => {
    const feed = trx
      .deleteFrom("device_event")
      .where("account_id", "=", accountId)
      .where("app_id", "=", appId)
      .where("device_label", "is not", null);
    let answered = feed;
    if (category) answered = answered.where("category", "=", category);
    if (oldest) answered = answered.where("created_at", ">=", oldest);
    await answered.execute();
    await feed.where("created_at", "<", expired).execute();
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

const attachedLike = (like: string) => sql<SqlBool>`EXISTS (
  SELECT 1 FROM json_each(device.attributes) AS attached WHERE attached.value LIKE ${like}
)`;

/**
 * Devices of an app, most recently seen first; `term` matches any name the device carries and
 * whatever the app attached to it, such as who is signed in.
 */
export function listDevices(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  term = "",
  filter: DeviceFilter = {},
): Promise<Device[]> {
  let query = db
    .selectFrom("device")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("app_id", "=", appId)
    .where(matchesDevice(filter));
  const needle = term.trim();
  if (needle) {
    const like = `%${needle}%`;
    query = query.where((eb) =>
      eb.or([...SEARCHED.map((column) => eb(column, "like", like)), attachedLike(like)]),
    );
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

/** The app-wide feed or one `category` of it, newest first. */
export function listActivity(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  category: string | null = null,
  limit = 100,
): Promise<DeviceEvent[]> {
  let query = db
    .selectFrom("device_event")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("app_id", "=", appId)
    .where("device_label", "is not", null);
  if (category) query = query.where("category", "=", category);
  return query.orderBy("created_at", "desc").limit(limit).execute();
}

/** How many events of each category the phone holds of the app-wide feed. */
export async function countActivity(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
): Promise<Record<string, number>> {
  const rows = await db
    .selectFrom("device_event")
    .select((eb) => ["category", eb.fn.countAll<number>().as("events")])
    .where("account_id", "=", accountId)
    .where("app_id", "=", appId)
    .where("device_label", "is not", null)
    .groupBy("category")
    .execute();
  return Object.fromEntries(rows.map((row) => [row.category, Number(row.events)]));
}
