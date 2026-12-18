import type { Kysely, Selectable } from "kysely";
import type { Database, DownloadStatus, DownloadTable } from "@/shared/database/schema";

export type Download = Selectable<DownloadTable>;

export type NewDownload = Omit<
  DownloadTable,
  | "status"
  | "bytes"
  | "error"
  | "package_name"
  | "signing_cert_sha256"
  | "created_at"
  | "updated_at"
>;

/**
 * Queues a download, or re-queues one that failed or was paused. A row that is already ready or
 * running is left alone, so pressing Download twice never restarts a finished file.
 */
export async function queueDownload(
  db: Kysely<Database>,
  row: NewDownload,
  at: string,
): Promise<void> {
  await db
    .insertInto("download")
    .values({ ...row, status: "queued", bytes: 0, error: null, created_at: at, updated_at: at })
    .onConflict((oc) =>
      oc
        .columns(["account_id", "artefact_id"])
        .doUpdateSet({ status: "queued", error: null, updated_at: at })
        .where("download.status", "in", ["failed", "paused"]),
    )
    .execute();
}

export async function markDownload(
  db: Kysely<Database>,
  accountId: string,
  artefactId: string,
  change: {
    status: DownloadStatus;
    bytes?: number;
    error?: string | null;
    package_name?: string | null;
    signing_cert_sha256?: string | null;
  },
  at: string,
): Promise<void> {
  await db
    .updateTable("download")
    .set({ ...change, updated_at: at })
    .where("account_id", "=", accountId)
    .where("artefact_id", "=", artefactId)
    .execute();
}

export async function removeDownload(
  db: Kysely<Database>,
  accountId: string,
  artefactId: string,
): Promise<void> {
  await db
    .deleteFrom("download")
    .where("account_id", "=", accountId)
    .where("artefact_id", "=", artefactId)
    .execute();
}

/** Downloads that were running when the app died: they resume as paused, never as running. */
export async function pauseInterrupted(db: Kysely<Database>, at: string): Promise<number> {
  const result = await db
    .updateTable("download")
    .set({ status: "paused", updated_at: at })
    .where("status", "in", ["queued", "downloading"])
    .executeTakeFirst();
  return Number(result.numUpdatedRows);
}

export async function findDownload(
  db: Kysely<Database>,
  accountId: string,
  artefactId: string,
): Promise<Download | null> {
  return (
    (await db
      .selectFrom("download")
      .selectAll()
      .where("account_id", "=", accountId)
      .where("artefact_id", "=", artefactId)
      .executeTakeFirst()) ?? null
  );
}

/** Every download of every account, newest first: the library is the phone's, not one server's. */
export function listDownloads(db: Kysely<Database>): Promise<Download[]> {
  return db.selectFrom("download").selectAll().orderBy("created_at", "desc").execute();
}
