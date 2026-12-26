import type { Kysely, Selectable } from "kysely";
import type {
  AppStatsTable,
  BundleTable,
  ChannelEventTable,
  ChannelTable,
  Database,
  NativeBuildTable,
} from "@/shared/database/schema";
import type { AppCatalog } from "./catalog.mappers";

export type Channel = Selectable<ChannelTable>;
export type NativeBuild = Selectable<NativeBuildTable>;
export type Bundle = Selectable<BundleTable>;
export type AppStats = Selectable<AppStatsTable>;
export type ChannelEvent = Selectable<ChannelEventTable>;

/** A channel with the builds it points at; null where it points at none, or at one not synced. */
export interface ServedChannel {
  channel: Channel;
  native: NativeBuild | null;
  bundle: Bundle | null;
}

const CHUNK = 50;

async function insertChunked<T extends keyof Database>(
  db: Kysely<Database>,
  table: T,
  rows: readonly Database[T][],
): Promise<void> {
  for (let i = 0; i < rows.length; i += CHUNK)
    await db
      .insertInto(table)
      .values(rows.slice(i, i + CHUNK) as never)
      .execute();
}

/** Replaces one app's catalogue in one transaction; a screen never sees channels without builds. */
export async function saveCatalog(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  catalog: AppCatalog,
): Promise<void> {
  await db.transaction().execute(async (trx) => {
    for (const table of ["channel", "native_build", "bundle", "app_stats"] as const)
      await trx
        .deleteFrom(table)
        .where("account_id", "=", accountId)
        .where("app_id", "=", appId)
        .execute();
    await insertChunked(trx, "channel", catalog.channels);
    await insertChunked(trx, "native_build", catalog.natives);
    await insertChunked(trx, "bundle", catalog.bundles);
    await trx.insertInto("app_stats").values(catalog.stats).execute();
  });
}

export async function saveChannelEvents(
  db: Kysely<Database>,
  accountId: string,
  channelId: string,
  rows: readonly ChannelEventTable[],
): Promise<void> {
  await db.transaction().execute(async (trx) => {
    await trx
      .deleteFrom("channel_event")
      .where("account_id", "=", accountId)
      .where("channel_id", "=", channelId)
      .execute();
    await insertChunked(trx, "channel_event", rows);
  });
}

/** What a delivery answered with: the channel's new pointers, without waiting for a full sync. */
export async function applyChannelPointers(
  db: Kysely<Database>,
  accountId: string,
  channel: Pick<
    ChannelTable,
    "id" | "paused" | "current_native_id" | "current_bundle_id" | "updated_at"
  >,
): Promise<void> {
  await db
    .updateTable("channel")
    .set({
      paused: channel.paused,
      current_native_id: channel.current_native_id,
      current_bundle_id: channel.current_bundle_id,
      updated_at: channel.updated_at,
    })
    .where("account_id", "=", accountId)
    .where("id", "=", channel.id)
    .execute();
}

export function listChannels(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
): Promise<Channel[]> {
  return db
    .selectFrom("channel")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("app_id", "=", appId)
    .orderBy("name")
    .execute();
}

const ids = (values: readonly (string | null)[]): string[] => [
  ...new Set(values.filter((value) => value !== null)),
];

/** An app's channels with what each serves. Reads `channel`, `native_build` and `bundle`. */
export async function listServedChannels(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
): Promise<ServedChannel[]> {
  const channels = await listChannels(db, accountId, appId);
  const nativeIds = ids(channels.map((channel) => channel.current_native_id));
  const bundleIds = ids(channels.map((channel) => channel.current_bundle_id));
  const [natives, bundles] = await Promise.all([
    nativeIds.length > 0
      ? db
          .selectFrom("native_build")
          .selectAll()
          .where("account_id", "=", accountId)
          .where("id", "in", nativeIds)
          .execute()
      : [],
    bundleIds.length > 0
      ? db
          .selectFrom("bundle")
          .selectAll()
          .where("account_id", "=", accountId)
          .where("id", "in", bundleIds)
          .execute()
      : [],
  ]);
  return channels.map((channel) => ({
    channel,
    native: natives.find((row) => row.id === channel.current_native_id) ?? null,
    bundle: bundles.find((row) => row.id === channel.current_bundle_id) ?? null,
  }));
}

export async function findChannel(
  db: Kysely<Database>,
  accountId: string,
  channelId: string,
): Promise<Channel | null> {
  return (
    (await db
      .selectFrom("channel")
      .selectAll()
      .where("account_id", "=", accountId)
      .where("id", "=", channelId)
      .executeTakeFirst()) ?? null
  );
}

export function listNatives(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
): Promise<NativeBuild[]> {
  return db
    .selectFrom("native_build")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("app_id", "=", appId)
    .orderBy("created_at", "desc")
    .execute();
}

export function listBundles(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
): Promise<Bundle[]> {
  return db
    .selectFrom("bundle")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("app_id", "=", appId)
    .orderBy("created_at", "desc")
    .execute();
}

export async function findNative(
  db: Kysely<Database>,
  accountId: string,
  id: string,
): Promise<NativeBuild | null> {
  return (
    (await db
      .selectFrom("native_build")
      .selectAll()
      .where("account_id", "=", accountId)
      .where("id", "=", id)
      .executeTakeFirst()) ?? null
  );
}

export async function findBundle(
  db: Kysely<Database>,
  accountId: string,
  id: string,
): Promise<Bundle | null> {
  return (
    (await db
      .selectFrom("bundle")
      .selectAll()
      .where("account_id", "=", accountId)
      .where("id", "=", id)
      .executeTakeFirst()) ?? null
  );
}

export async function findStats(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
): Promise<AppStats | null> {
  return (
    (await db
      .selectFrom("app_stats")
      .selectAll()
      .where("account_id", "=", accountId)
      .where("app_id", "=", appId)
      .executeTakeFirst()) ?? null
  );
}

export function listChannelEvents(
  db: Kysely<Database>,
  accountId: string,
  channelId: string,
): Promise<ChannelEvent[]> {
  return db
    .selectFrom("channel_event")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("channel_id", "=", channelId)
    .orderBy("id", "desc")
    .execute();
}
