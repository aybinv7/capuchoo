import { APP_ROLE_ORDER, roleRank, type AppRole } from "@capuchoo/core";
import { sql } from "kysely";
import type { Db } from "../db/database";

export interface NewNotification {
  user_id: string;
  app_id: string | null;
  kind: string;
  title: string;
  body: string;
  data: unknown;
}

/** Registers a phone's push token for a user; a token moving to another user follows the phone. */
export async function upsertPushToken(
  db: Db,
  input: { token: string; userId: string; platform: string; label: string | null; now: Date },
): Promise<void> {
  await db
    .insertInto("push_tokens")
    .values({
      token: input.token,
      user_id: input.userId,
      platform: input.platform,
      label: input.label,
      last_seen_at: input.now,
    })
    .onConflict((oc) =>
      oc.column("token").doUpdateSet({
        user_id: input.userId,
        platform: input.platform,
        label: input.label,
        last_seen_at: input.now,
      }),
    )
    .execute();
}

export async function deletePushToken(db: Db, userId: string, token: string): Promise<boolean> {
  const result = await db
    .deleteFrom("push_tokens")
    .where("token", "=", token)
    .where("user_id", "=", userId)
    .executeTakeFirst();
  return Number(result.numDeletedRows) > 0;
}

export async function deleteTokens(db: Db, tokens: readonly string[]): Promise<void> {
  if (tokens.length === 0) return;
  await db
    .deleteFrom("push_tokens")
    .where("token", "in", [...tokens])
    .execute();
}

export function pushTokensFor(db: Db, userIds: readonly string[]) {
  if (userIds.length === 0) return Promise.resolve([]);
  return db
    .selectFrom("push_tokens")
    .select(["token", "user_id"])
    .where("user_id", "in", [...userIds])
    .execute();
}

/**
 * Who on an app holds at least `minimum`: its explicit members, plus the owners and admins of its
 * organization, who are admins of every app in it. Instance admins are not added - they see every
 * app, and telling them about every one would be noise.
 */
export async function appRecipients(db: Db, appId: string, minimum: AppRole): Promise<string[]> {
  const allowed = APP_ROLE_ORDER.filter((role) => roleRank(role) >= roleRank(minimum));
  const members = await db
    .selectFrom("app_permissions")
    .select("user_id")
    .where("app_id", "=", appId)
    .where("role", "in", allowed)
    .execute();
  const orgAdmins = await db
    .selectFrom("organization_members as m")
    .innerJoin("apps", "apps.organization_id", "m.organization_id")
    .select("m.user_id")
    .where("apps.id", "=", appId)
    .where("m.role", "in", ["owner", "admin"])
    .execute();
  return [...new Set([...members, ...orgAdmins].map((row) => row.user_id))];
}

/** The users among `userIds` who get `kind` pushed: their own choice, else the kind's default. */
export async function pushEnabled(
  db: Db,
  userIds: readonly string[],
  kind: string,
  byDefault: boolean,
): Promise<string[]> {
  if (userIds.length === 0) return [];
  const rows = await db
    .selectFrom("notification_preferences")
    .select(["user_id", "push"])
    .where("kind", "=", kind)
    .where("user_id", "in", [...userIds])
    .execute();
  const chosen = new Map(rows.map((row) => [row.user_id, row.push]));
  return userIds.filter((id) => chosen.get(id) ?? byDefault);
}

export async function insertNotifications(db: Db, rows: readonly NewNotification[]) {
  if (rows.length === 0) return [];
  return db
    .insertInto("notifications")
    .values(rows.map((row) => ({ ...row, data: JSON.stringify(row.data) })))
    .returning(["id", "user_id"])
    .execute();
}

export function listNotifications(
  db: Db,
  userId: string,
  options: { before: string | null; limit: number },
) {
  let query = db
    .selectFrom("notifications")
    .leftJoin("apps", "apps.id", "notifications.app_id")
    .select([
      "notifications.id",
      "notifications.app_id",
      "notifications.kind",
      "notifications.title",
      "notifications.body",
      "notifications.data",
      "notifications.created_at",
      "notifications.read_at",
    ])
    .where("notifications.user_id", "=", userId)
    .orderBy("notifications.id", "desc")
    .limit(options.limit);
  if (options.before) query = query.where("notifications.id", "<", options.before);
  return query.execute();
}

export async function unreadCount(db: Db, userId: string): Promise<number> {
  const row = await db
    .selectFrom("notifications")
    .select(sql<string>`count(*)`.as("count"))
    .where("user_id", "=", userId)
    .where("read_at", "is", null)
    .executeTakeFirst();
  return Number(row?.count ?? 0);
}

export async function markRead(
  db: Db,
  userId: string,
  ids: readonly string[] | "all",
  now: Date,
): Promise<number> {
  let query = db
    .updateTable("notifications")
    .set({ read_at: now })
    .where("user_id", "=", userId)
    .where("read_at", "is", null);
  if (ids !== "all") {
    if (ids.length === 0) return 0;
    query = query.where("id", "in", [...ids]);
  }
  const result = await query.executeTakeFirst();
  return Number(result.numUpdatedRows);
}

export function listPreferences(db: Db, userId: string) {
  return db
    .selectFrom("notification_preferences")
    .select(["kind", "push"])
    .where("user_id", "=", userId)
    .execute();
}

export async function setPreference(
  db: Db,
  userId: string,
  kind: string,
  push: boolean,
): Promise<void> {
  await db
    .insertInto("notification_preferences")
    .values({ user_id: userId, kind, push })
    .onConflict((oc) => oc.columns(["user_id", "kind"]).doUpdateSet({ push }))
    .execute();
}

/** Notifications older than the retention window go; an inbox is not an archive. */
export async function pruneNotifications(db: Db, before: Date): Promise<number> {
  const result = await db
    .deleteFrom("notifications")
    .where("created_at", "<", before)
    .executeTakeFirst();
  return Number(result.numDeletedRows);
}
