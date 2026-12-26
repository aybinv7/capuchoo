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

/** The attributes of the phone a session came from: the server's word, else the device list's. */
interface Owned {
  owner_attributes: string | null;
}
export type OwnedRecording = Recording & Owned;
export type OwnedIssueSession = IssueSession & Owned;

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

/** Where an error happened, newest first. Reads `issue_session` and `device`. */
export function listIssueSessions(
  db: Kysely<Database>,
  accountId: string,
  issueId: string,
): Promise<OwnedIssueSession[]> {
  return db
    .selectFrom("issue_session")
    .leftJoin("device", (join) =>
      join
        .onRef("device.account_id", "=", "issue_session.account_id")
        .onRef("device.app_id", "=", "issue_session.app_id")
        .onRef("device.device_id", "=", "issue_session.device_id"),
    )
    .selectAll("issue_session")
    .select((eb) =>
      eb.fn.coalesce("issue_session.attributes", "device.attributes").as("owner_attributes"),
    )
    .where("issue_session.account_id", "=", accountId)
    .where("issue_session.issue_id", "=", issueId)
    .orderBy("issue_session.started_at", "desc")
    .execute();
}

export type RecordingFilter = "all" | "errors" | "reports";

/** Narrows a session list beyond its kind: one device, one build, one channel. */
export interface RecordingRefine {
  deviceUuid?: string | null;
  version?: string | null;
  channel?: string | null;
}

/** An app's stored sessions with whose phone each came from. Reads `recording` and `device`. */
export function listRecordings(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  filter: RecordingFilter,
  refine: RecordingRefine = {},
): Promise<OwnedRecording[]> {
  let query = db
    .selectFrom("recording")
    .leftJoin("device", (join) =>
      join
        .onRef("device.account_id", "=", "recording.account_id")
        .onRef("device.id", "=", "recording.device_uuid"),
    )
    .selectAll("recording")
    .select((eb) =>
      eb.fn.coalesce("recording.attributes", "device.attributes").as("owner_attributes"),
    )
    .where("recording.account_id", "=", accountId)
    .where("recording.app_id", "=", appId);
  if (filter === "errors") query = query.where("recording.error_count", ">", 0);
  if (filter === "reports") query = query.where("recording.note", "is not", null);
  if (refine.deviceUuid) query = query.where("recording.device_uuid", "=", refine.deviceUuid);
  if (refine.version) query = query.where("recording.version_name", "=", refine.version);
  if (refine.channel) query = query.where("recording.channel", "=", refine.channel);
  return query.orderBy("recording.started_at", "desc").execute();
}

export interface RecordingFacets {
  devices: {
    uuid: string;
    device: string;
    deviceId: string;
    label: string | null;
    attributes: string | null;
    sessions: number;
  }[];
  versions: { value: string; sessions: number }[];
  channels: { value: string; sessions: number }[];
}

/**
 * What the stored sessions can be narrowed by, with how many sessions each choice keeps. A
 * device's label is the one the fleet knows it by, else what the recorder said of its hardware.
 */
export async function recordingFacets(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
): Promise<RecordingFacets> {
  const scope = db
    .selectFrom("recording")
    .where("recording.account_id", "=", accountId)
    .where("recording.app_id", "=", appId);
  const [devices, versions, channels] = await Promise.all([
    scope
      .leftJoin("device", (join) =>
        join
          .onRef("device.account_id", "=", "recording.account_id")
          .onRef("device.id", "=", "recording.device_uuid"),
      )
      .where("recording.device_uuid", "!=", "")
      .select((eb) => [
        "recording.device_uuid as uuid",
        eb.fn.max("recording.device").as("device"),
        eb.fn.max("recording.device_id").as("deviceId"),
        eb.fn
          .max(
            eb.fn.coalesce(
              "device.custom_id",
              eb.fn<string | null>("nullif", ["device.device_name", "device.model"]),
              "device.model_name",
            ),
          )
          .as("label"),
        eb.fn.max(eb.fn.coalesce("recording.attributes", "device.attributes")).as("attributes"),
        eb.fn.countAll<number>().as("sessions"),
      ])
      .groupBy("recording.device_uuid")
      .orderBy("sessions", "desc")
      .execute(),
    scope
      .where("recording.version_name", "is not", null)
      .select((eb) => ["recording.version_name as value", eb.fn.countAll<number>().as("sessions")])
      .groupBy("recording.version_name")
      .orderBy("value", "desc")
      .execute(),
    scope
      .where("recording.channel", "is not", null)
      .select((eb) => ["recording.channel as value", eb.fn.countAll<number>().as("sessions")])
      .groupBy("recording.channel")
      .orderBy("sessions", "desc")
      .execute(),
  ]);
  return {
    devices: devices.map((row) => ({
      uuid: row.uuid,
      device: String(row.device ?? "{}"),
      deviceId: String(row.deviceId ?? ""),
      label: row.label ? String(row.label) : null,
      attributes: row.attributes ? String(row.attributes) : null,
      sessions: Number(row.sessions),
    })),
    versions: versions.map((row) => ({ value: String(row.value), sessions: Number(row.sessions) })),
    channels: channels.map((row) => ({ value: String(row.value), sessions: Number(row.sessions) })),
  };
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

/**
 * Sessions fetched for one device, merged in beside the app's latest rather than replacing them.
 * The app's next sync still replaces the whole set, so a device screen fetches again when opened.
 */
export async function upsertRecordings(
  db: Kysely<Database>,
  rows: readonly RecordingTable[],
): Promise<void> {
  for (let i = 0; i < rows.length; i += CHUNK)
    await db
      .insertInto("recording")
      .values(rows.slice(i, i + CHUNK) as RecordingTable[])
      .onConflict((oc) =>
        oc.columns(["account_id", "id"]).doUpdateSet((eb) => ({
          device_uuid: eb.ref("excluded.device_uuid"),
          version_name: eb.ref("excluded.version_name"),
          version_code: eb.ref("excluded.version_code"),
          channel: eb.ref("excluded.channel"),
          note: eb.ref("excluded.note"),
          device: eb.ref("excluded.device"),
          attributes: eb.ref("excluded.attributes"),
          ended_at: eb.ref("excluded.ended_at"),
          duration_ms: eb.ref("excluded.duration_ms"),
          segment_count: eb.ref("excluded.segment_count"),
          size_bytes: eb.ref("excluded.size_bytes"),
          error_count: eb.ref("excluded.error_count"),
          finished: eb.ref("excluded.finished"),
          live: eb.ref("excluded.live"),
        })),
      )
      .execute();
}

/** One device's sessions, newest first. */
export function listDeviceRecordings(
  db: Kysely<Database>,
  accountId: string,
  appId: string,
  deviceUuid: string,
  limit?: number,
): Promise<Recording[]> {
  let query = db
    .selectFrom("recording")
    .selectAll()
    .where("account_id", "=", accountId)
    .where("app_id", "=", appId)
    .where("device_uuid", "=", deviceUuid)
    .orderBy("started_at", "desc");
  if (limit) query = query.limit(limit);
  return query.execute();
}

/** A recording seen only through an issue is kept too, so its replay opens with its facts. */
export async function upsertRecording(db: Kysely<Database>, row: RecordingTable): Promise<void> {
  await db
    .insertInto("recording")
    .values(row)
    .onConflict((oc) => oc.columns(["account_id", "id"]).doUpdateSet(row))
    .execute();
}
