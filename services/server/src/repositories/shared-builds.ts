import type { Db } from "../db/database";
import type { App, NativeBuild } from "../db/schema";

/** The app's first shared build number, or null when each channel serves its own flavour. */
export async function sharedBuildsFrom(db: Db, appId: string): Promise<number | null> {
  const row = await db
    .selectFrom("apps")
    .select("shared_builds_from")
    .where("id", "=", appId)
    .executeTakeFirst();
  return row?.shared_builds_from ?? null;
}

/** The same, holding the setting still until the transaction ends so a number stays valid. */
export async function holdSharedBuildsFrom(db: Db, appId: string): Promise<number | null> {
  const row = await db
    .selectFrom("apps")
    .select("shared_builds_from")
    .where("id", "=", appId)
    .forShare()
    .executeTakeFirst();
  return row?.shared_builds_from ?? null;
}

/** Locks the app row: numbering and identifiers are not changed by anyone else meanwhile. */
export function lockApp(db: Db, appId: string): Promise<App | undefined> {
  return db.selectFrom("apps").selectAll().where("id", "=", appId).forUpdate().executeTakeFirst();
}

export function setSharedBuildsFrom(db: Db, appId: string, from: number | null): Promise<App> {
  return db
    .updateTable("apps")
    .set({ shared_builds_from: from, updated_at: new Date() })
    .where("id", "=", appId)
    .returningAll()
    .executeTakeFirstOrThrow();
}

/**
 * The highest native build number the app ever used on any flavour and platform. Deleted builds
 * count: they may still be installed.
 */
export async function highestBuildNumber(db: Db, appId: string): Promise<number> {
  const row = await db
    .selectFrom("native_builds")
    .select((eb) => eb.fn.max("version_code").as("highest"))
    .where("app_id", "=", appId)
    .executeTakeFirst();
  return Number(row?.highest ?? 0);
}

/** The highest number counted over all flavours on a platform, deleted builds included. */
export async function highestSharedNumber(
  db: Db,
  appId: string,
  platform: string,
): Promise<number> {
  const row = await db
    .selectFrom("native_builds")
    .select((eb) => eb.fn.max("version_code").as("highest"))
    .where("app_id", "=", appId)
    .where("platform", "=", platform as NativeBuild["platform"])
    .where("shared_code", "=", true)
    .executeTakeFirst();
  return Number(row?.highest ?? 0);
}

/** Identifiers bound to one flavour: phones hold those flavours as separate apps. */
export async function flavouredIdentifiers(db: Db, appId: string): Promise<string[]> {
  const rows = await db
    .selectFrom("app_identifiers")
    .select("bundle_id")
    .where("app_id", "=", appId)
    .where("flavour", "is not", null)
    .orderBy("bundle_id")
    .execute();
  return rows.map((row) => row.bundle_id);
}

/** The certificate of the newest build counted over all flavours. */
export async function latestSharedCert(db: Db, appId: string, platform: string) {
  const row = await db
    .selectFrom("native_builds")
    .select(["signing_cert_sha256", "version_code", "flavour"])
    .where("app_id", "=", appId)
    .where("platform", "=", platform as NativeBuild["platform"])
    .where("shared_code", "=", true)
    .where("signing_cert_sha256", "is not", null)
    .where("deleted_at", "is", null)
    .orderBy("version_code", "desc")
    .limit(1)
    .executeTakeFirst();
  return row ?? null;
}
