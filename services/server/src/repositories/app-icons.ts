import type { AppIconSource } from "@capuchoo/core";
import type { Db } from "../db/database";
import type { App } from "../db/schema";

export interface StoredIcon {
  storageKey: string;
  sha256: string;
  contentType: string;
  source: AppIconSource;
}

export interface IconChange {
  app: App;
  /** The blob the app pointed at before, when it is no longer referenced. */
  orphanedKey: string | null;
}

/**
 * Points an app at an uploaded icon, at an external URL, or at nothing. The two are exclusive, so
 * setting one clears the other. The previous key is read under a row lock, so two concurrent
 * replacements each orphan exactly the blob they displaced.
 */
export function setAppIcon(
  db: Db,
  appId: string,
  icon: { stored: StoredIcon } | { externalUrl: string | null },
): Promise<IconChange> {
  return db.transaction().execute(async (trx) => {
    const before = await trx
      .selectFrom("apps")
      .select("icon_storage_key")
      .where("id", "=", appId)
      .forUpdate()
      .executeTakeFirstOrThrow();
    const stored = "stored" in icon ? icon.stored : null;
    const app = await trx
      .updateTable("apps")
      .set({
        icon_url: "externalUrl" in icon ? icon.externalUrl : null,
        icon_storage_key: stored?.storageKey ?? null,
        icon_sha256: stored?.sha256 ?? null,
        icon_content_type: stored?.contentType ?? null,
        icon_source: stored?.source ?? null,
        updated_at: new Date(),
      })
      .where("id", "=", appId)
      .returningAll()
      .executeTakeFirstOrThrow();
    const previous = before.icon_storage_key;
    return { app, orphanedKey: previous && previous !== app.icon_storage_key ? previous : null };
  });
}

/** Records who owns an icon that is already stored, when the same bytes are uploaded again. */
export function setAppIconSource(db: Db, appId: string, source: AppIconSource): Promise<App> {
  return db
    .updateTable("apps")
    .set({ icon_source: source, updated_at: new Date() })
    .where("id", "=", appId)
    .where("icon_storage_key", "is not", null)
    .returningAll()
    .executeTakeFirstOrThrow();
}
