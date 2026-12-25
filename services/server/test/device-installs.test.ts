import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { saveRule } from "../src/repositories/recording-rules";
import { upsertRecorderHealth } from "../src/repositories/recorder-health";
import { createTestContext, seedApp, type TestContext } from "./harness";

const PHONE = "a".repeat(64);
const OTHER_PHONE = "b".repeat(64);

let ctx: TestContext;
let owner: { id: string; token: string };
let appId: string;
let channels: Record<string, { id: string; name: string }>;

beforeEach(async () => {
  ctx = await createTestContext();
  owner = await ctx.user("owner@acme.test");
  const seeded = await seedApp(ctx, owner.token);
  appId = seeded.app.id;
  channels = seeded.channels;
});
afterEach(async () => {
  await ctx.close();
});

function check(deviceId: string, extra: Record<string, unknown> = {}) {
  return ctx.request("/api/update", {
    method: "POST",
    json: {
      app_id: "com.acme.app",
      device_id: deviceId,
      platform: "android",
      version_name: "builtin",
      version_code: "10",
      model: "24117RN76G",
      ...extra,
    },
  });
}

async function devices() {
  const response = await ctx.request(`/api/apps/${appId}/devices`, { token: owner.token });
  return (await response.json()).devices as Record<string, unknown>[];
}

async function session(deviceUuid: string, deviceId: string) {
  return ctx.db
    .insertInto("recording_sessions")
    .values({
      app_id: appId,
      session_key: crypto.randomUUID(),
      device_uuid: deviceUuid,
      device_id: deviceId,
      platform: "android",
      version_name: "1.0.0",
      start: "launch",
      mode: "session",
      started_at: new Date(),
      ended_at: new Date(),
      last_segment_at: new Date(),
    })
    .returning("id")
    .executeTakeFirstOrThrow();
}

const health = (deviceId: string, deviceUuid: string | null) =>
  upsertRecorderHealth(ctx.db, {
    appId,
    deviceId,
    deviceUuid,
    platform: "android",
    versionName: "1.0.0",
    channel: null,
    health: {} as never,
    seenAt: new Date(),
  });

const rule = (deviceUuid: string, policy: unknown) =>
  saveRule(ctx.db, {
    appId,
    scope: "device",
    channelId: null,
    deviceUuid,
    policy,
    liveUntil: null,
    updatedBy: null,
    now: new Date(),
  });

describe("a phone that reinstalls the app", () => {
  it("stays one device, with its first-seen date, its history and its sessions", async () => {
    await check("install-1", { stableKey: PHONE, version_name: "1.2.0" });
    const [before] = await devices();
    await session(String(before!.id), "install-1");
    await health("install-1", String(before!.id));

    await check("install-2", { stableKey: PHONE });

    const after = await devices();
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({
      id: before!.id,
      device_id: "install-2",
      created_at: before!.created_at,
      version_name: null,
    });
    expect(await ctx.db.selectFrom("device_events").select("device_uuid").execute()).toEqual([
      { device_uuid: before!.id },
      { device_uuid: before!.id },
    ]);
    expect(
      await ctx.db.selectFrom("recording_sessions").select(["device_uuid", "device_id"]).execute(),
    ).toEqual([{ device_uuid: before!.id, device_id: "install-2" }]);
    expect(
      await ctx.db.selectFrom("recorder_health").select(["device_uuid", "device_id"]).execute(),
    ).toEqual([{ device_uuid: before!.id, device_id: "install-2" }]);
  });

  it("is still served the channel it was assigned, from its very first check", async () => {
    await check("install-1", { stableKey: PHONE, channel: "prod" });
    const [device] = await devices();
    await ctx.request(`/api/devices/${String(device!.id)}/channel`, {
      method: "PUT",
      token: owner.token,
      json: { channel_id: channels.staging!.id },
    });

    await check("install-2", { stableKey: PHONE, channel: "prod" });

    expect((await devices())[0]).toMatchObject({
      channel_id: channels.staging!.id,
      assigned_channel_id: channels.staging!.id,
    });
  });

  it("forgets the channel the device chose, as the app itself does", async () => {
    await check("install-1", { stableKey: PHONE, channel: "prod" });
    await ctx.db
      .updateTable("devices")
      .set({ self_channel_id: channels.dev!.id })
      .where("app_id", "=", appId)
      .execute();

    await check("install-2", { stableKey: PHONE, channel: "prod" });

    expect((await devices())[0]).toMatchObject({
      channel_id: channels.prod!.id,
      self_channel_id: null,
    });
  });

  it("folds in the row the OTA plugin made by checking first, without the key", async () => {
    await check("install-1", { stableKey: PHONE, attributes: { rep: "R-1" } });
    const [before] = await devices();
    await rule(String(before!.id), { mode: "off" });
    await health("install-1", String(before!.id));

    await check("install-2");
    const created = (await devices()).find((device) => device.device_id === "install-2");
    await rule(String(created!.id), { mode: "session" });
    await session(String(created!.id), "install-2");
    await health("install-2", String(created!.id));
    expect(await devices()).toHaveLength(2);

    await check("install-2", { stableKey: PHONE });

    const after = await devices();
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({
      id: before!.id,
      device_id: "install-2",
      attributes: { rep: "R-1" },
    });
    expect(
      await ctx.db.selectFrom("recording_rules").select(["device_uuid", "policy"]).execute(),
    ).toEqual([{ device_uuid: before!.id, policy: { mode: "session" } }]);
    expect(
      await ctx.db.selectFrom("recorder_health").select(["device_uuid", "device_id"]).execute(),
    ).toEqual([{ device_uuid: before!.id, device_id: "install-2" }]);
    expect(await ctx.db.selectFrom("recording_sessions").select("device_uuid").execute()).toEqual([
      { device_uuid: before!.id },
    ]);
    const events = await ctx.db.selectFrom("device_events").select("device_uuid").execute();
    expect(events).toHaveLength(3);
    expect(new Set(events.map((event) => event.device_uuid))).toEqual(new Set([before!.id]));
  });
});

describe("phones that are not the same", () => {
  it("stay apart when only the model matches, with or without a key", async () => {
    await check("install-1", { stableKey: PHONE });
    await check("install-2", { stableKey: OTHER_PHONE });
    await check("install-3");
    expect(await devices()).toHaveLength(3);
  });

  it("are not merged when one restored the other's backup and shares its id", async () => {
    await check("install-1", { stableKey: PHONE });
    await check("install-2", { stableKey: OTHER_PHONE });
    expect((await check("install-1", { stableKey: OTHER_PHONE })).status).toBe(200);
    const rows = await ctx.db
      .selectFrom("devices")
      .select(["device_id", "stable_key"])
      .orderBy("device_id")
      .execute();
    expect(rows).toEqual([
      { device_id: "install-1", stable_key: PHONE },
      { device_id: "install-2", stable_key: OTHER_PHONE },
    ]);
  });

  it("ignores a key that is not a digest, and never returns one", async () => {
    await check("install-1", { stableKey: "4f1d2c3b4a596877" });
    await check("install-2", { stableKey: "4f1d2c3b4a596877" });
    const listed = await devices();
    expect(listed).toHaveLength(2);
    await check("install-1", { stableKey: PHONE });
    const detail = await (
      await ctx.request(`/api/devices/${String(listed[0]!.id)}`, { token: owner.token })
    ).json();
    expect(detail).not.toHaveProperty("stable_key");
    expect((await devices())[0]).not.toHaveProperty("stable_key");
  });
});
