import type { Kysely, Selectable } from "kysely";
import type { ServerShareLink } from "@/shared/api/shareLinks";
import type { Database, ShareLinkTable } from "@/shared/database/schema";

export type ShareLink = Selectable<ShareLinkTable>;

export function toShareLink(
  accountId: string,
  appId: string,
  row: ServerShareLink,
): ShareLinkTable {
  return {
    account_id: accountId,
    id: row.id,
    app_id: appId,
    url: row.url,
    target: row.target,
    channel_id: row.channel_id,
    channel_name: row.channel_name,
    native_id: row.native_id,
    version_name: row.version_name,
    version_code: row.version_code,
    environment: row.environment,
    created_by: row.created_by,
    created_at: row.created_at,
    expires_at: row.expires_at,
    downloads: row.downloads,
    last_download_at: row.last_download_at,
  };
}

/** Replaces an app's links with the server's: one turned off on the dashboard goes here too. */
export async function saveShareLinks(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  rows: readonly ShareLinkTable[],
): Promise<void> {
  await db.transaction().execute(async (trx) => {
    await trx
      .deleteFrom("share_link")
      .where("account_id", "=", accountId)
      .where("app_id", "=", appId)
      .execute();
    if (rows.length > 0)
      await trx
        .insertInto("share_link")
        .values([...rows])
        .execute();
  });
}

export async function addShareLink(db: Kysely<Database>, row: ShareLinkTable): Promise<void> {
  await db
    .insertInto("share_link")
    .values(row)
    .onConflict((oc) => oc.columns(["account_id", "id"]).doNothing())
    .execute();
}

export async function removeShareLink(
  db: Kysely<Database>,
  accountId: string,
  linkId: string,
): Promise<void> {
  await db
    .deleteFrom("share_link")
    .where("account_id", "=", accountId)
    .where("id", "=", linkId)
    .execute();
}

/** An app's links, newest first, expired ones included until the next sync drops them. */
export function listShareLinks(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
): Promise<ShareLink[]> {
  return db
    .selectFrom("share_link")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("app_id", "=", appId)
    .orderBy("created_at", "desc")
    .execute();
}
