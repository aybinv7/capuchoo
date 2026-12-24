import { sql } from "kysely";
import type { Db } from "../db/database";
import type { ShareLink } from "../db/schema";

export type ShareTargetIds =
  | { channelId: string; nativeId: null }
  | { channelId: null; nativeId: string };

export function insertShareLink(
  db: Db,
  input: ShareTargetIds & { appId: string; createdBy: string; expiresAt: Date; createdAt: Date },
): Promise<ShareLink> {
  return db
    .insertInto("share_links")
    .values({
      app_id: input.appId,
      channel_id: input.channelId,
      native_id: input.nativeId,
      created_by: input.createdBy,
      created_at: input.createdAt,
      expires_at: input.expiresAt,
    })
    .returningAll()
    .executeTakeFirstOrThrow();
}

export function findShareLink(db: Db, id: string): Promise<ShareLink | undefined> {
  return db.selectFrom("share_links").selectAll().where("id", "=", id).executeTakeFirst();
}

const active = (db: Db, appId: string, now: Date) =>
  db
    .selectFrom("share_links as link")
    .where("link.app_id", "=", appId)
    .where("link.revoked_at", "is", null)
    .where("link.expires_at", ">", now);

export async function countActiveShareLinks(db: Db, appId: string, now: Date): Promise<number> {
  const row = await active(db, appId, now)
    .select((eb) => eb.fn.countAll().as("count"))
    .executeTakeFirstOrThrow();
  return Number(row.count);
}

/** The links that open today, newest first, with what each one gives right now. */
export function listActiveShareLinks(db: Db, appId: string, now: Date, id?: string) {
  return active(db, appId, now)
    .leftJoin("channels as channel", "channel.id", "link.channel_id")
    .leftJoin("native_builds as build", (join) =>
      join
        .on("build.id", "=", sql<string>`coalesce(link.native_id, channel.current_native_id)`)
        .on("build.deleted_at", "is", null),
    )
    .leftJoin("users", "users.id", "link.created_by")
    .selectAll("link")
    .select([
      "channel.name as channel_name",
      "channel.environment as channel_environment",
      "build.version_name",
      "build.version_code",
      "build.flavour",
      "users.email as created_by_email",
    ])
    .$if(id !== undefined, (query) => query.where("link.id", "=", id ?? ""))
    .orderBy("link.created_at", "desc")
    .orderBy("link.id")
    .execute();
}

export type ActiveShareLink = Awaited<ReturnType<typeof listActiveShareLinks>>[number];

/** Turns a link off. False when it was already off, so only the first call is recorded. */
export async function revokeShareLink(db: Db, id: string, now: Date): Promise<boolean> {
  const result = await db
    .updateTable("share_links")
    .set({ revoked_at: now })
    .where("id", "=", id)
    .where("revoked_at", "is", null)
    .executeTakeFirst();
  return result.numUpdatedRows > 0n;
}

export async function countShareDownload(db: Db, id: string, now: Date): Promise<void> {
  await db
    .updateTable("share_links")
    .set((eb) => ({ downloads: eb("downloads", "+", 1), last_download_at: now }))
    .where("id", "=", id)
    .execute();
}
