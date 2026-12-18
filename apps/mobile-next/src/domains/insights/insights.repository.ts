import type { Kysely, Selectable } from "kysely";
import type {
  Database,
  IssueSessionTable,
  IssueStatus,
  IssueTable,
  RecordingStatsTable,
  RecordingTable,
} from "@/shared/database/schema";
import type { Insights } from "./insights.mappers";

export type Issue = Selectable<IssueTable>;
export type Recording = Selectable<RecordingTable>;
export type RecordingStats = Selectable<RecordingStatsTable>;
export type IssueSession = Selectable<IssueSessionTable>;

const CHUNK = 100;

async function insertChunks<T extends "issue" | "recording" | "issue_session">(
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

/** Replaces one app's stats, issues and sessions in one transaction: a half-synced app is worse. */
export async function saveInsights(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  insights: Insights,
): Promise<void> {
  await db.transaction().execute(async (trx) => {
    for (const table of ["recording_stats", "issue", "recording"] as const)
      await trx
        .deleteFrom(table)
        .where("account_id", "=", accountId)
        .where("app_id", "=", appId)
        .execute();
    await trx.insertInto("recording_stats").values(insights.stats).execute();
    await insertChunks(trx, "issue", insights.issues);
    await insertChunks(trx, "recording", insights.recordings);
  });
}

export async function saveIssueSessions(
  db: Kysely<Database>,
  accountId: string,
  issueId: string,
  rows: readonly IssueSessionTable[],
): Promise<void> {
  await db.transaction().execute(async (trx) => {
    await trx
      .deleteFrom("issue_session")
      .where("account_id", "=", accountId)
      .where("issue_id", "=", issueId)
      .execute();
    await insertChunks(trx, "issue_session", rows);
  });
}

/** The server said yes; the row says so at once, and the next sync settles anything else. */
export async function setIssueStatus(
  db: Kysely<Database>,
  accountId: string,
  issueId: string,
  status: IssueStatus,
  at: string,
): Promise<void> {
  await db
    .updateTable("issue")
    .set({ status, resolved_at: status === "resolved" ? at : null })
    .where("account_id", "=", accountId)
    .where("id", "=", issueId)
    .execute();
}

export async function findRecordingStats(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
): Promise<RecordingStats | null> {
  const row = await db
    .selectFrom("recording_stats")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("app_id", "=", appId)
    .executeTakeFirst();
  return row ?? null;
}

export type IssueFilter = "unresolved" | "resolved";

export function listIssues(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  filter: IssueFilter,
): Promise<Issue[]> {
  return db
    .selectFrom("issue")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("app_id", "=", appId)
    .where("status", filter === "resolved" ? "=" : "!=", "resolved")
    .orderBy("last_seen", "desc")
    .execute();
}

export async function findIssue(
  db: Kysely<Database>,
  accountId: string,
  issueId: string,
): Promise<Issue | null> {
  const row = await db
    .selectFrom("issue")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("id", "=", issueId)
    .executeTakeFirst();
  return row ?? null;
}

export function listIssueSessions(
  db: Kysely<Database>,
  accountId: string,
  issueId: string,
): Promise<IssueSession[]> {
  return db
    .selectFrom("issue_session")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("issue_id", "=", issueId)
    .orderBy("started_at", "desc")
    .execute();
}

export type RecordingFilter = "all" | "errors" | "reports";

export function listRecordings(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  filter: RecordingFilter,
): Promise<Recording[]> {
  let query = db
    .selectFrom("recording")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("app_id", "=", appId);
  if (filter === "errors") query = query.where("error_count", ">", 0);
  if (filter === "reports") query = query.where("note", "is not", null);
  return query.orderBy("started_at", "desc").execute();
}

export async function findRecording(
  db: Kysely<Database>,
  accountId: string,
  recordingId: string,
): Promise<Recording | null> {
  const row = await db
    .selectFrom("recording")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("id", "=", recordingId)
    .executeTakeFirst();
  return row ?? null;
}

/** A recording seen only through an issue is kept too, so its replay opens with its facts. */
export async function upsertRecording(db: Kysely<Database>, row: RecordingTable): Promise<void> {
  await db
    .insertInto("recording")
    .values(row)
    .onConflict((oc) => oc.columns(["account_id", "id"]).doUpdateSet(row))
    .execute();
}
