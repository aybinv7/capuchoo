import { emptyLanes } from "@capuchoo/replay";
import { describe, expect, test } from "vite-plus/test";
import { deleteAccount, upsertAccount } from "../src/domains/accounts/accounts.repository.js";
import { toDevice } from "../src/domains/fleet/fleet.mappers.js";
import { saveDevices } from "../src/domains/fleet/fleet.repository.js";
import {
  toIssueSessions,
  toIssues,
  toRecordings,
  toRecordingStats,
} from "../src/domains/insights/insights.mappers.js";
import {
  findRecordingStats,
  listIssues,
  listIssueSessions,
  listDeviceRecordings,
  listRecordings,
  recordingFacets,
  saveInsights,
  saveIssueSessions,
  setIssueStatus,
  upsertRecording,
  upsertRecordings,
} from "../src/domains/insights/insights.repository.js";
import { buildActivity } from "../src/modules/sessions/composables/useSessionActivity.js";
import { formatDuration } from "../src/shared/utils/format/format.js";
import { migratedDatabase } from "./support/database.js";

const AT = "2026-12-18T10:00:00.000Z";
const ACCOUNT = "https://one.test#u1";
const APP = "app1";

const stats = {
  days: 30,
  totals: {
    sessions: 10,
    error_sessions: 2,
    reports: 1,
    devices: 4,
    bytes: 1,
    duration_ms: 1,
    live_now: 0,
    error_rate: 0.2,
    avg_duration_ms: 5000,
  },
  daily: [{ day: "2026-12-17", sessions: 10, error_sessions: 2, devices: 4 }],
  starts: [],
  versions: [{ version: "1.2.0", sessions: 10, error_sessions: 2, devices: 4, last_seen: AT }],
  issues: { open: 1, regressed: 1, new: 0 },
  recorders: { total: 4, online: 2, degraded: 0, live_rules: 0 },
};

const issue = (id: string, status: "open" | "resolved" | "regressed", lastSeen = AT) => ({
  id,
  message: `boom ${id}`,
  frame: null,
  status,
  occurrences: 3,
  sessions: 2,
  devices: 1,
  first_version: "1.0.0",
  last_version: "1.2.0",
  first_seen: AT,
  last_seen: lastSeen,
  resolved_at: status === "resolved" ? AT : null,
});

const recording = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  device_uuid: "dev-uuid-1",
  device_id: "phone-1",
  platform: "android",
  version_name: "1.2.0",
  version_code: 12,
  channel: "prod",
  start: "shake",
  note: null,
  device: { model: "Pixel" },
  started_at: AT,
  ended_at: AT,
  duration_ms: 5000,
  segment_count: 2,
  size_bytes: 100,
  error_count: 0,
  finished: true,
  live: false,
  ...extra,
});

async function seeded() {
  const db = await migratedDatabase();
  await upsertAccount(
    db,
    { id: ACCOUNT, endpoint: "https://one.test", userId: "u1", email: "a@one.test" },
    AT,
  );
  return db;
}

describe("insights repository", () => {
  test("a sync replaces one app's stats, errors and sessions; a report seen twice is kept once", async () => {
    const db = await seeded();
    const insights = () => ({
      stats: toRecordingStats(ACCOUNT, APP, stats, AT),
      issues: toIssues(ACCOUNT, APP, [
        issue("i1", "open"),
        issue("i2", "regressed", "2026-12-18T11:00:00.000Z"),
        issue("i3", "resolved"),
      ]),
      recordings: toRecordings(ACCOUNT, APP, [
        [recording("r1"), recording("r2", { note: "stuck", error_count: 1 })],
        [recording("r2", { note: "stuck", error_count: 1 })],
      ]),
    });
    await saveInsights(db, ACCOUNT, APP, insights());
    await saveInsights(db, ACCOUNT, APP, insights());

    expect((await findRecordingStats(db, ACCOUNT, APP))?.error_rate).toBe(0.2);
    expect((await listIssues(db, ACCOUNT, APP, "unresolved")).map((row) => row.id)).toEqual([
      "i2",
      "i1",
    ]);
    expect((await listIssues(db, ACCOUNT, APP, "resolved")).map((row) => row.id)).toEqual(["i3"]);
    expect(await listRecordings(db, ACCOUNT, APP, "all")).toHaveLength(2);
    expect((await listRecordings(db, ACCOUNT, APP, "reports")).map((row) => row.id)).toEqual([
      "r2",
    ]);
    expect((await listRecordings(db, ACCOUNT, APP, "errors")).map((row) => row.id)).toEqual(["r2"]);
  });

  test("resolving moves an error between the lists, and reopening clears when", async () => {
    const db = await seeded();
    await saveInsights(db, ACCOUNT, APP, {
      stats: toRecordingStats(ACCOUNT, APP, stats, AT),
      issues: toIssues(ACCOUNT, APP, [issue("i1", "open")]),
      recordings: [],
    });
    await setIssueStatus(db, ACCOUNT, "i1", "resolved", AT);
    expect((await listIssues(db, ACCOUNT, APP, "resolved"))[0]?.resolved_at).toBe(AT);
    await setIssueStatus(db, ACCOUNT, "i1", "open", AT);
    expect((await listIssues(db, ACCOUNT, APP, "unresolved"))[0]?.resolved_at).toBeNull();
  });

  test("issue sessions and a recording opened from one are kept, and go with the account", async () => {
    const db = await seeded();
    await saveIssueSessions(
      db,
      ACCOUNT,
      "i1",
      toIssueSessions(ACCOUNT, APP, "i1", [
        {
          id: "r9",
          device_id: "phone-2",
          version_name: null,
          note: null,
          started_at: AT,
          offset_ms: 1200,
          occurrences: 2,
        },
      ]),
    );
    const [row] = toRecordings(ACCOUNT, APP, [[recording("r9")]]);
    await upsertRecording(db, row!);
    await upsertRecording(db, { ...row!, error_count: 4 });
    expect((await listIssueSessions(db, ACCOUNT, "i1"))[0]?.offset_ms).toBe(1200);
    expect((await listRecordings(db, ACCOUNT, APP, "errors"))[0]?.error_count).toBe(4);

    await deleteAccount(db, ACCOUNT);
    expect(await listIssueSessions(db, ACCOUNT, "i1")).toEqual([]);
    expect(await listRecordings(db, ACCOUNT, APP, "all")).toEqual([]);
  });

  test("a blank note is not a report, and counts never go negative", () => {
    const [row] = toRecordings(ACCOUNT, APP, [[recording("r1", { note: "  ", error_count: -3 })]]);
    expect(row?.note).toBeNull();
    expect(row?.device_uuid).toBe("dev-uuid-1");
    expect(row?.error_count).toBe(0);
  });
});

describe("whose session it was", () => {
  const phone = (attributes: Record<string, unknown>) =>
    toDevice(ACCOUNT, {
      id: "dev-uuid-1",
      app_id: APP,
      device_id: "phone-1",
      custom_id: null,
      platform: "android",
      is_emulator: false,
      version_name: "1.2.0",
      version_builtin: null,
      version_code: null,
      version_os: null,
      channel_id: null,
      channel_name: null,
      device_name: null,
      manufacturer: null,
      model: "Pixel",
      attributes,
      last_seen_at: AT,
      created_at: AT,
    });
  const issueSession = (attributes?: Record<string, unknown>) =>
    toIssueSessions(ACCOUNT, APP, "i1", [
      {
        id: "r1",
        device_id: "phone-1",
        attributes,
        version_name: null,
        note: null,
        started_at: AT,
        offset_ms: 0,
        occurrences: 1,
      },
    ]);
  const amina = JSON.stringify({ name: "Amina B." });

  test("the session's own word comes first, even when it says nobody", async () => {
    const db = await seeded();
    await saveDevices(db, ACCOUNT, APP, [phone({ name: "Karim" })]);
    await upsertRecordings(
      db,
      toRecordings(ACCOUNT, APP, [
        [
          recording("r1", { attributes: { name: "Amina B." } }),
          recording("r2", { attributes: {} }),
        ],
      ]),
    );
    const rows = await listRecordings(db, ACCOUNT, APP, "all");
    expect(new Map(rows.map((row) => [row.id, row.owner_attributes]))).toEqual(
      new Map([
        ["r1", amina],
        ["r2", "{}"],
      ]),
    );
  });

  test("a server that does not say is answered by the phone's own row", async () => {
    const db = await seeded();
    await upsertRecordings(db, toRecordings(ACCOUNT, APP, [[recording("r1")]]));
    await saveIssueSessions(db, ACCOUNT, "i1", issueSession());
    expect((await listRecordings(db, ACCOUNT, APP, "all"))[0]?.owner_attributes).toBeNull();

    await saveDevices(db, ACCOUNT, APP, [phone({ name: "Amina B." })]);
    expect((await listRecordings(db, ACCOUNT, APP, "all"))[0]?.owner_attributes).toBe(amina);
    expect((await listIssueSessions(db, ACCOUNT, "i1"))[0]?.owner_attributes).toBe(amina);
    expect((await recordingFacets(db, ACCOUNT, APP)).devices[0]?.attributes).toBe(amina);

    await saveIssueSessions(db, ACCOUNT, "i1", issueSession({ name: "Nadia" }));
    expect((await listIssueSessions(db, ACCOUNT, "i1"))[0]?.owner_attributes).toBe(
      JSON.stringify({ name: "Nadia" }),
    );
  });
});

describe("session activity", () => {
  test("keeps steps, routes, errors and failed requests in order, relative to the start", () => {
    const lanes = emptyLanes();
    const origin = 1_000_000;
    lanes.console.push(
      {
        id: "c1",
        t: origin + 300,
        level: "error",
        text: "boom\nat x",
        stack: null,
        site: "app.js:1",
        source: "console",
      },
      {
        id: "c2",
        t: origin + 50,
        level: "log",
        text: "noise",
        stack: null,
        site: null,
        source: "console",
      },
    );
    lanes.network.push(
      {
        id: "n1",
        t: origin + 200,
        transport: "fetch",
        method: "GET",
        url: "/api/a",
        status: 500,
        duration: 1,
        error: null,
        traceId: null,
        requestHeaders: {},
        responseHeaders: {},
        requestBody: null,
        responseBody: null,
        responseSize: null,
      },
      {
        id: "n2",
        t: origin + 210,
        transport: "fetch",
        method: "GET",
        url: "/api/b",
        status: 200,
        duration: 1,
        error: null,
        traceId: null,
        requestHeaders: {},
        responseHeaders: {},
        requestBody: null,
        responseBody: null,
        responseSize: null,
      },
    );
    lanes.markers.push({ id: "m1", t: origin + 100, kind: "route", label: "/orders", data: {} });

    expect(
      buildActivity(lanes, origin).map((item) => [item.id, item.at, item.kind, item.title]),
    ).toEqual([
      ["m1", 100, "route", "/orders"],
      ["n1", 200, "request", "GET /api/a"],
      ["c1", 300, "error", "boom"],
    ]);
  });

  test("formats durations as a timecode", () => {
    expect(formatDuration(7000)).toBe("0:07");
    expect(formatDuration(760_000)).toBe("12:40");
    expect(formatDuration(3_723_000)).toBe("1:02:03");
    expect(formatDuration(Number.NaN)).toBe("0:00");
  });
});

describe("narrowing sessions", () => {
  const rows = () =>
    toRecordings(ACCOUNT, APP, [
      [
        recording("a", { started_at: "2026-12-18T09:00:00.000Z" }),
        recording("b", {
          device_uuid: "dev-uuid-2",
          device: { model: "Redmi" },
          version_name: "1.3.0",
          started_at: "2026-12-18T10:00:00.000Z",
        }),
        recording("c", { channel: "staging", started_at: "2026-12-18T11:00:00.000Z" }),
      ],
    ]);

  test("a device, a version and a channel each narrow the list, and combine", async () => {
    const db = await seeded();
    await upsertRecordings(db, rows());
    const ids = async (refine: Parameters<typeof listRecordings>[4]) =>
      (await listRecordings(db, ACCOUNT, APP, "all", refine)).map((row) => row.id);
    expect(await ids({ deviceUuid: "dev-uuid-1" })).toEqual(["c", "a"]);
    expect(await ids({ version: "1.3.0" })).toEqual(["b"]);
    expect(await ids({ deviceUuid: "dev-uuid-1", channel: "prod" })).toEqual(["a"]);
  });

  test("a device's sessions merge in without dropping the app's, newest first and capped", async () => {
    const db = await seeded();
    await upsertRecordings(db, rows());
    await upsertRecordings(db, toRecordings(ACCOUNT, APP, [[recording("a", { error_count: 2 })]]));
    const latest = await listDeviceRecordings(db, ACCOUNT, APP, "dev-uuid-1", 1);
    expect(latest.map((row) => row.id)).toEqual(["c"]);
    const all = await listDeviceRecordings(db, ACCOUNT, APP, "dev-uuid-1");
    expect(all.find((row) => row.id === "a")?.error_count).toBe(2);
    expect(await listRecordings(db, ACCOUNT, APP, "all")).toHaveLength(3);
  });

  test("the choices count what each keeps", async () => {
    const db = await seeded();
    await upsertRecordings(db, rows());
    const facets = await recordingFacets(db, ACCOUNT, APP);
    expect(facets.devices.map((row) => [row.uuid, row.sessions])).toEqual([
      ["dev-uuid-1", 2],
      ["dev-uuid-2", 1],
    ]);
    expect(facets.versions).toEqual([
      { value: "1.3.0", sessions: 1 },
      { value: "1.2.0", sessions: 2 },
    ]);
    expect(facets.channels.map((row) => row.value).sort()).toEqual(["prod", "staging"]);
  });
});
