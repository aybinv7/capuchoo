import type { Kysely, Selectable } from "kysely";
import type { BuildTable, Database } from "@/shared/database/schema";

export type Build = Selectable<BuildTable>;

const CHUNK = 60;

/**
 * Replaces an app's latest builds. A detail already fetched is kept for a build whose status did
 * not move; a build that moved drops it, since its jobs and steps moved with it.
 */
export async function saveBuilds(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  rows: readonly BuildTable[],
): Promise<void> {
  await db.transaction().execute(async (trx) => {
    const kept = await trx
      .selectFrom("build")
      .select(["id", "status", "detail"])
      .where("account_id", "=", accountId)
      .where("app_id", "=", appId)
      .where("detail", "is not", null)
      .execute();
    const details = new Map(kept.map((row) => [row.id, row]));
    await trx
      .deleteFrom("build")
      .where("account_id", "=", accountId)
      .where("app_id", "=", appId)
      .execute();
    const merged = rows.map((row) => {
      const before = details.get(row.id);
      return before && before.status === row.status ? { ...row, detail: before.detail } : row;
    });
    for (let i = 0; i < merged.length; i += CHUNK)
      await trx
        .insertInto("build")
        .values(merged.slice(i, i + CHUNK))
        .execute();
  });
}

export async function saveBuild(db: Kysely<Database>, row: BuildTable): Promise<void> {
  await db
    .insertInto("build")
    .values(row)
    .onConflict((oc) =>
      oc.columns(["account_id", "id"]).doUpdateSet((eb) => ({
        status: eb.ref("excluded.status"),
        error: eb.ref("excluded.error"),
        version_name: eb.ref("excluded.version_name"),
        version_code: eb.ref("excluded.version_code"),
        bundle_id: eb.ref("excluded.bundle_id"),
        native_id: eb.ref("excluded.native_id"),
        channels: eb.ref("excluded.channels"),
        child_count: eb.ref("excluded.child_count"),
        detail: eb.ref("excluded.detail"),
        started_at: eb.ref("excluded.started_at"),
        finished_at: eb.ref("excluded.finished_at"),
      })),
    )
    .execute();
}

export function listBuilds(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
): Promise<Build[]> {
  return db
    .selectFrom("build")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("app_id", "=", appId)
    .orderBy("created_at", "desc")
    .execute();
}

export function findBuild(
  db: Kysely<Database>,
  accountId: string,
  buildId: string,
): Promise<Build | undefined> {
  return db
    .selectFrom("build")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("id", "=", buildId)
    .executeTakeFirst();
}
