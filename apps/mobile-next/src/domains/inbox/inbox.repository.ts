import type { Kysely, Selectable } from "kysely";
import type { ServerNotification } from "@/shared/api/types";
import type { Database, NotificationTable } from "@/shared/database/schema";

export type InboxEntry = Selectable<NotificationTable>;

export function toInboxRows(
  accountId: string,
  rows: readonly ServerNotification[],
): NotificationTable[] {
  return rows.map((row) => ({
    account_id: accountId,
    id: String(row.id),
    app_id: row.app_id,
    kind: row.kind,
    data: JSON.stringify(row.data ?? {}),
    created_at: row.created_at,
    read_at: row.read_at,
  }));
}

/** The server's latest page replaces this account's inbox; older entries live on the server. */
export async function saveInbox(
  db: Kysely<Database>,
  accountId: string,
  rows: readonly NotificationTable[],
): Promise<void> {
  await db.transaction().execute(async (trx) => {
    await trx.deleteFrom("notification").where("account_id", "=", accountId).execute();
    for (let i = 0; i < rows.length; i += 100)
      await trx
        .insertInto("notification")
        .values(rows.slice(i, i + 100))
        .execute();
  });
}

/** Marks entries read here at once; the server is told separately and wins on the next sync. */
export async function markInboxRead(
  db: Kysely<Database>,
  accountId: string,
  ids: readonly string[] | "all",
  at: string,
): Promise<void> {
  let query = db
    .updateTable("notification")
    .set({ read_at: at })
    .where("account_id", "=", accountId)
    .where("read_at", "is", null);
  if (ids !== "all") {
    if (ids.length === 0) return;
    query = query.where("id", "in", [...ids]);
  }
  await query.execute();
}

export function listInbox(db: Kysely<Database>, accountId: string): Promise<InboxEntry[]> {
  return db
    .selectFrom("notification")
    .selectAll()
    .where("account_id", "=", accountId)
    .orderBy("created_at", "desc")
    .execute();
}

export async function countUnread(db: Kysely<Database>, accountId: string): Promise<number> {
  const row = await db
    .selectFrom("notification")
    .select((eb) => eb.fn.countAll<number>().as("count"))
    .where("account_id", "=", accountId)
    .where("read_at", "is", null)
    .executeTakeFirst();
  return Number(row?.count ?? 0);
}

export function parseData(json: string): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
  } catch {
    return {};
  }
}
