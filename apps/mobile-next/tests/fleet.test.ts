import { describe, expect, test } from "vite-plus/test";
import { deleteAccount, upsertAccount } from "../src/domains/accounts/accounts.repository.js";
import {
  deviceLabel,
  toActivity,
  toDevice,
  toDeviceEvents,
} from "../src/domains/fleet/fleet.mappers.js";
import {
  countActivity,
  findDevice,
  listActivity,
  listDeviceEvents,
  listDevices,
  saveActivity,
  saveDeviceDetail,
  saveDevices,
} from "../src/domains/fleet/fleet.repository.js";
import type { ServerDevice } from "../src/shared/api/fleet.types.js";
import { migratedDatabase } from "./support/database.js";

const AT = "2026-12-19T10:00:00.000Z";
const NOW = Date.parse("2026-12-20T10:00:00.000Z");
const ACCOUNT = "https://one.test#u1";
const APP = "app1";

const device = (id: string, seen: string, extra: Partial<ServerDevice> = {}): ServerDevice => ({
  id,
  app_id: APP,
  device_id: `hw-${id}`,
  custom_id: null,
  platform: "android",
  is_emulator: false,
  version_name: "1.2.0",
  version_builtin: "1.0.0",
  version_code: 12,
  version_os: "14",
  channel_id: "c1",
  channel_name: "production",
  device_name: null,
  manufacturer: "Xiaomi",
  model: `Redmi ${id}`,
  attributes: { store: "Oran" },
  last_seen_at: seen,
  created_at: AT,
  ...extra,
});

const event = (id: string, at: string) => ({
  id,
  kind: "ota",
  action: "set",
  category: "delivered",
  status: null,
  version_from: "1.1.0",
  version_to: "1.2.0",
  error: null,
  created_at: at,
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

describe("fleet repository", () => {
  test("a device list sync replaces the app's devices, newest first, and keeps a fetched summary", async () => {
    const db = await seeded();
    await saveDeviceDetail(
      db,
      toDevice(ACCOUNT, {
        ...device("d1", "2026-12-18T09:00:00.000Z"),
        summary: {
          days: 30,
          checks: 4,
          delivered: 1,
          failed: 0,
          last_delivered: null,
          last_failure: null,
        },
      }),
      [],
    );
    await saveDevices(db, ACCOUNT, APP, [
      toDevice(ACCOUNT, device("d1", "2026-12-18T09:00:00.000Z")),
      toDevice(ACCOUNT, device("d2", "2026-12-19T09:00:00.000Z")),
    ]);

    const rows = await listDevices(db, ACCOUNT, APP);
    expect(rows.map((row) => row.id)).toEqual(["d2", "d1"]);
    expect(rows[1]?.summary).toContain('"checks":4');

    await saveDevices(db, ACCOUNT, APP, [toDevice(ACCOUNT, device("d2", AT))]);
    expect((await listDevices(db, ACCOUNT, APP)).map((row) => row.id)).toEqual(["d2"]);
  });

  test("search matches any name a device carries", async () => {
    const db = await seeded();
    await saveDevices(db, ACCOUNT, APP, [
      toDevice(ACCOUNT, device("d1", AT, { custom_id: "store-oran" })),
      toDevice(ACCOUNT, device("d2", AT, { model: "Pixel 8", attributes: null })),
    ]);
    expect((await listDevices(db, ACCOUNT, APP, "oran")).map((row) => row.id)).toEqual(["d1"]);
    expect((await listDevices(db, ACCOUNT, APP, "pixel")).map((row) => row.id)).toEqual(["d2"]);
  });

  test("search finds who is on a phone, by what the app attached and not by its keys", async () => {
    const db = await seeded();
    const person = { name: "Amina B.", email: "amina@acme.test" };
    await saveDevices(db, ACCOUNT, APP, [
      toDevice(ACCOUNT, device("d1", AT, { attributes: person })),
      toDevice(ACCOUNT, device("d2", AT, { attributes: { name: "Karim" } })),
    ]);
    const found = async (term: string) =>
      (await listDevices(db, ACCOUNT, APP, term)).map((row) => row.id);
    expect(await found("amina")).toEqual(["d1"]);
    expect(await found("acme.test")).toEqual(["d1"]);
    expect(await found("email")).toEqual([]);
  });

  test("the list narrows by when a device was seen, its channel and its version", async () => {
    const db = await seeded();
    await saveDevices(db, ACCOUNT, APP, [
      toDevice(ACCOUNT, device("new", "2026-12-20T09:00:00.000Z")),
      toDevice(ACCOUNT, device("old", "2026-12-10T09:00:00.000Z", { channel_id: "c2" })),
      toDevice(ACCOUNT, device("bare", "2026-12-09T09:00:00.000Z", { version_name: "builtin" })),
      toDevice(ACCOUNT, device("none", "2026-12-08T09:00:00.000Z", { version_name: null })),
    ]);
    const kept = async (filter: Parameters<typeof listDevices>[4]) =>
      (await listDevices(db, ACCOUNT, APP, "", filter)).map((row) => row.id);
    expect(await kept({ activeSince: "2026-12-19T10:00:00.000Z" })).toEqual(["new"]);
    expect(await kept({ channelId: "c2" })).toEqual(["old"]);
    expect(await kept({ version: "1.2.0" })).toEqual(["new", "old"]);
    expect(await kept({ version: "builtin" })).toEqual(["bare", "none"]);
    expect(await kept({ version: "1.2.0", channelId: "c1" })).toEqual(["new"]);
    expect(await kept({})).toHaveLength(4);
  });

  test("a narrowed fetch replaces only what it asked about", async () => {
    const db = await seeded();
    await saveDevices(db, ACCOUNT, APP, [
      toDevice(ACCOUNT, device("a", "2026-12-20T09:00:00.000Z")),
      toDevice(ACCOUNT, device("gone", "2026-12-20T08:00:00.000Z")),
      toDevice(ACCOUNT, device("quiet", "2026-12-01T09:00:00.000Z")),
    ]);
    await saveDevices(
      db,
      ACCOUNT,
      APP,
      [
        toDevice(ACCOUNT, device("a", "2026-12-20T09:30:00.000Z")),
        toDevice(ACCOUNT, device("quiet", "2026-12-20T09:20:00.000Z")),
      ],
      { filter: { activeSince: "2026-12-19T10:00:00.000Z" } },
    );
    expect((await listDevices(db, ACCOUNT, APP)).map((row) => [row.id, row.last_seen_at])).toEqual([
      ["a", "2026-12-20T09:30:00.000Z"],
      ["quiet", "2026-12-20T09:20:00.000Z"],
    ]);
  });

  test("a page that is not the whole fleet keeps the older devices it never listed", async () => {
    const db = await seeded();
    await saveDevices(db, ACCOUNT, APP, [
      toDevice(ACCOUNT, device("removed", "2026-12-20T08:00:00.000Z")),
      toDevice(ACCOUNT, device("older", "2026-12-01T09:00:00.000Z")),
    ]);
    await saveDevices(
      db,
      ACCOUNT,
      APP,
      [toDevice(ACCOUNT, device("a", "2026-12-20T07:00:00.000Z"))],
      { complete: false },
    );
    expect((await listDevices(db, ACCOUNT, APP)).map((row) => row.id)).toEqual(["a", "older"]);
  });

  test("a model is found by the name it is sold under, and a later read can add that name", async () => {
    const db = await seeded();
    const coded = device("d9", AT, { model: "24117RN76G" });
    await saveDeviceDetail(db, toDevice(ACCOUNT, coded), []);
    expect(await listDevices(db, ACCOUNT, APP, "note 14")).toEqual([]);

    await saveDeviceDetail(db, toDevice(ACCOUNT, { ...coded, model_name: "Redmi Note 14" }), []);
    expect((await listDevices(db, ACCOUNT, APP, "note 14")).map((row) => row.id)).toEqual(["d9"]);
    expect((await findDevice(db, ACCOUNT, "d9"))?.model_name).toBe("Redmi Note 14");
  });

  test("a device's timeline and the app feed share rows without erasing each other", async () => {
    const db = await seeded();
    const row = toDevice(ACCOUNT, device("d1", AT));
    await saveDeviceDetail(db, row, toDeviceEvents(ACCOUNT, APP, "d1", [event("e1", AT)]));
    await saveActivity(
      db,
      ACCOUNT,
      APP,
      toActivity(ACCOUNT, APP, [
        {
          ...event("e1", AT),
          device: { id: "d1", custom_id: null, device_name: null, model: "Redmi" },
        },
        { ...event("e2", "2026-12-19T11:00:00.000Z"), device: null },
      ]),
      { now: NOW },
    );

    expect((await listActivity(db, ACCOUNT, APP)).map((item) => item.device_label)).toEqual([
      "Redmi",
    ]);

    await saveDeviceDetail(db, row, toDeviceEvents(ACCOUNT, APP, "d1", [event("e3", AT)]));
    expect((await listDeviceEvents(db, ACCOUNT, "d1")).map((item) => item.id).sort()).toEqual([
      "e1",
      "e3",
    ]);
    expect(await listActivity(db, ACCOUNT, APP)).toHaveLength(1);
  });

  test("one kind of the feed is fetched beside the rest, which lasts a month", async () => {
    const db = await seeded();
    const ref = {
      id: "d1",
      custom_id: null,
      device_name: null,
      model: "Redmi",
      attributes: { name: "Amina B." },
    };
    const page = (...rows: [id: string, category: string, at: string][]) =>
      toActivity(
        ACCOUNT,
        APP,
        rows.map(([id, category, at]) => ({ ...event(id, at), category, device: ref })),
      );
    await saveActivity(
      db,
      ACCOUNT,
      APP,
      page(["c1", "check", "2026-12-20T09:00:00.000Z"], ["f1", "failed", AT]),
      { complete: false, now: NOW },
    );
    await saveActivity(
      db,
      ACCOUNT,
      APP,
      page(
        ["f2", "failed", "2026-12-18T09:00:00.000Z"],
        ["f3", "failed", "2026-12-02T09:00:00.000Z"],
      ),
      { category: "failed", now: NOW },
    );
    const kept = async (category: string | null = null) =>
      (await listActivity(db, ACCOUNT, APP, category)).map((row) => row.id);
    expect(await kept()).toEqual(["c1", "f2", "f3"]);
    expect(await kept("failed")).toEqual(["f2", "f3"]);
    expect(await countActivity(db, ACCOUNT, APP)).toEqual({ check: 1, failed: 2 });
    expect((await listActivity(db, ACCOUNT, APP))[0]?.device_label).toBe("Amina B. · Redmi");

    await saveActivity(db, ACCOUNT, APP, page(["c2", "check", "2027-01-10T09:00:00.000Z"]), {
      complete: false,
      now: Date.parse("2027-01-10T10:00:00.000Z"),
    });
    expect(await kept()).toEqual(["c2", "c1", "f2"]);
  });

  test("removing an account removes its devices and events", async () => {
    const db = await seeded();
    await saveDeviceDetail(
      db,
      toDevice(ACCOUNT, device("d1", AT)),
      toDeviceEvents(ACCOUNT, APP, "d1", [event("e1", AT)]),
    );
    await deleteAccount(db, ACCOUNT);
    expect(await findDevice(db, ACCOUNT, "d1")).toBeUndefined();
    expect(await listDeviceEvents(db, ACCOUNT, "d1")).toEqual([]);
  });

  test("a device is named by what a person set before what the hardware reports", () => {
    const base = { id: "0123456789", custom_id: null, device_name: null, model: null };
    expect(deviceLabel(base)).toBe("01234567");
    expect(deviceLabel({ ...base, model: "Pixel" })).toBe("Pixel");
    expect(deviceLabel({ ...base, model: "Pixel", custom_id: "till-3" })).toBe("till-3");
    expect(
      deviceLabel({
        ...base,
        device_name: "24117RN76G",
        model: "24117RN76G",
        model_name: "Redmi Note 14",
      }),
    ).toBe("Redmi Note 14");
  });
});
