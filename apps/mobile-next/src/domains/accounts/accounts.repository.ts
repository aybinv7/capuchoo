import type { Kysely, Selectable } from "kysely";
import type { AccountTable, AppTable, Database, OrganizationTable } from "@/shared/database/schema";
import type { AccountSnapshot } from "./accounts.mappers";

export type Account = Selectable<AccountTable>;
export type Organization = Selectable<OrganizationTable>;
export type App = Selectable<AppTable>;

export interface AccountIdentity {
  id: string;
  endpoint: string;
  userId: string;
  email: string;
}

const CHUNK = 100;

/** Creates the account row on first sign-in, refreshes its identity after, never duplicates. */
export async function upsertAccount(
  db: Kysely<Database>,
  identity: AccountIdentity,
  at: string,
): Promise<void> {
  await db
    .insertInto("account")
    .values({
      id: identity.id,
      endpoint: identity.endpoint,
      user_id: identity.userId,
      email: identity.email,
      full_name: "",
      instance_admin: 0,
      needs_sign_in: 0,
      synced_at: null,
      created_at: at,
    })
    .onConflict((conflict) =>
      conflict.column("id").doUpdateSet({ email: identity.email, needs_sign_in: 0 }),
    )
    .execute();
}

/**
 * Replaces what the server says this account reaches, in one transaction, so a screen never sees
 * organizations without their apps. Rows of other accounts are untouched.
 */
export async function saveSnapshot(
  db: Kysely<Database>,
  accountId: string,
  snapshot: AccountSnapshot,
  at: string,
): Promise<void> {
  await db.transaction().execute(async (trx) => {
    await trx
      .updateTable("account")
      .set({
        full_name: snapshot.fullName,
        instance_admin: snapshot.instanceAdmin ? 1 : 0,
        needs_sign_in: 0,
        synced_at: at,
      })
      .where("id", "=", accountId)
      .execute();

    await trx.deleteFrom("organization").where("account_id", "=", accountId).execute();
    await trx.deleteFrom("app").where("account_id", "=", accountId).execute();
    for (let i = 0; i < snapshot.organizations.length; i += CHUNK)
      await trx
        .insertInto("organization")
        .values(snapshot.organizations.slice(i, i + CHUNK))
        .execute();
    for (let i = 0; i < snapshot.apps.length; i += CHUNK)
      await trx
        .insertInto("app")
        .values(snapshot.apps.slice(i, i + CHUNK))
        .execute();

    const kept = snapshot.apps.map((app) => app.id);
    for (const table of [
      "setting_change",
      "app_setting",
      "share_link",
      "recording_rule",
      "device_event",
      "device",
      "build",
      "issue_session",
      "issue",
      "recording",
      "recording_stats",
      "app_stats",
      "bundle",
      "native_build",
      "channel",
    ] as const) {
      let stale = trx.deleteFrom(table).where("account_id", "=", accountId);
      if (kept.length > 0) stale = stale.where("app_id", "not in", kept);
      await stale.execute();
    }
  });
}

export async function markNeedsSignIn(db: Kysely<Database>, accountId: string): Promise<void> {
  await db.updateTable("account").set({ needs_sign_in: 1 }).where("id", "=", accountId).execute();
}

/** Foreign keys are per connection in SQLite, so the children are removed explicitly. */
export async function deleteAccount(db: Kysely<Database>, accountId: string): Promise<void> {
  await db.transaction().execute(async (trx) => {
    for (const table of [
      "setting_change",
      "app_setting",
      "share_link",
      "recording_rule",
      "device_event",
      "device",
      "build",
      "issue_session",
      "issue",
      "recording",
      "recording_stats",
      "notification",
      "download",
      "channel_event",
      "app_stats",
      "bundle",
      "native_build",
      "channel",
    ] as const)
      await trx.deleteFrom(table).where("account_id", "=", accountId).execute();
    await trx.deleteFrom("app").where("account_id", "=", accountId).execute();
    await trx.deleteFrom("organization").where("account_id", "=", accountId).execute();
    await trx.deleteFrom("account").where("id", "=", accountId).execute();
  });
}

export function listAccounts(db: Kysely<Database>): Promise<Account[]> {
  return db.selectFrom("account").selectAll().orderBy("created_at").execute();
}

export function listOrganizations(db: Kysely<Database>): Promise<Organization[]> {
  return db.selectFrom("organization").selectAll().orderBy("account_id").orderBy("name").execute();
}

export function listApps(
  db: Kysely<Database>,
  accountId: string,
  organizationId: string,
): Promise<App[]> {
  return db
    .selectFrom("app")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("organization_id", "=", organizationId)
    .orderBy("name")
    .execute();
}

export async function findApp(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
): Promise<App | null> {
  const row = await db
    .selectFrom("app")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("id", "=", appId)
    .executeTakeFirst();
  return row ?? null;
}

/** Records an app's new icon, or its removal, as the server answered it. */
export async function setAppIcon(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  iconUrl: string | null,
): Promise<void> {
  await db
    .updateTable("app")
    .set({ icon_url: iconUrl })
    .where("account_id", "=", accountId)
    .where("id", "=", appId)
    .execute();
}

/**
 * The accounts that reach an app id, the preferred one first. A push names an app, not a server,
 * and the same server signed in twice reaches the same app through two accounts.
 */
/** Apps registered under a bundle identifier on any signed-in server, the preferred account first. */
export function findAppsByBundle(
  db: Kysely<Database>,
  bundleId: string,
  preferAccountId: string | null,
): Promise<App[]> {
  return db
    .selectFrom("app")
    .selectAll()
    .where("bundle_id", "=", bundleId)
    .orderBy((eb) => eb("account_id", "=", preferAccountId ?? ""), "desc")
    .execute();
}

export function findAppAnywhere(
  db: Kysely<Database>,
  appId: string,
  preferAccountId: string | null,
): Promise<App[]> {
  return db
    .selectFrom("app")
    .selectAll()
    .where("id", "=", appId)
    .orderBy((eb) => eb("account_id", "=", preferAccountId ?? ""), "desc")
    .execute();
}
