import { describe, expect, test } from "vite-plus/test";
import { deleteAccount, upsertAccount } from "../src/domains/accounts/accounts.repository.js";
import {
  deviceLabel,
  toActivity,
  toDevice,
  toDeviceEvents,
} from "../src/domains/fleet/fleet.mappers.js";
import {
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
      toDevice(ACCOUNT, device("d2", AT, { model: "Pixel 8" })),
    ]);
    expect((await listDevices(db, ACCOUNT, APP, "oran")).map((row) => row.id)).toEqual(["d1"]);
    expect((await listDevices(db, ACCOUNT, APP, "pixel")).map((row) => row.id)).toEqual(["d2"]);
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
