import { describe, expect, test } from "vite-plus/test";
import { upsertAccount } from "../src/domains/accounts/accounts.repository.js";
import {
  listRecordingRules,
  removeRecordingRule,
  saveRecordingRules,
  toRecordingRule,
} from "../src/domains/recording/recording.repository.js";
import { appLayer, parsePatch, withChange } from "../src/domains/recording/recordingPolicy.js";
import { migratedDatabase } from "./support/database.js";

const AT = "2026-12-19T10:00:00.000Z";
const ACCOUNT = "https://one.test#u1";
const APP = "app1";

describe("recording policy on the phone", () => {
  test("changing one field keeps every other field the layer set", () => {
    const patch = { tracks: { network: false }, wifiOnly: true, mode: "off" as const };
    expect(withChange(patch, { mode: "buffer" })).toEqual({
      tracks: { network: false },
      wifiOnly: true,
      mode: "buffer",
    });
  });

  test("a mode above the ceiling raises the ceiling, so the server does not clamp it back", () => {
    expect(withChange({ ceiling: "buffer" }, { mode: "session" })).toEqual({
      ceiling: "session",
      mode: "session",
    });
    expect(withChange({}, { mode: "buffer" }).ceiling).toBeUndefined();
  });

  test("an empty or broken layer reads as the defaults", () => {
    expect(parsePatch("{")).toEqual({});
    expect(parsePatch("[1]")).toEqual({});
    expect(appLayer({})).toMatchObject({ mode: "off", ceiling: "session", wifiOnly: false });
  });
});

describe("recording rules repository", () => {
  test("rules come back named by their channel or device, app rule first", async () => {
    const db = await migratedDatabase();
    await upsertAccount(
      db,
      { id: ACCOUNT, endpoint: "https://one.test", userId: "u1", email: "a@one.test" },
      AT,
    );
    const rule = (id: string, scope: "app" | "channel" | "device", target: string | null) =>
      toRecordingRule(ACCOUNT, APP, {
        id,
        scope,
        channel_id: scope === "channel" ? target : null,
        device_uuid: scope === "device" ? target : null,
        policy: { mode: "session" },
        live_until: null,
        updated_at: AT,
      });
    await saveRecordingRules(db, ACCOUNT, APP, [
      rule("r2", "device", "d1"),
      rule("r1", "app", null),
      rule("r3", "channel", "c-missing"),
    ]);

    const rows = await listRecordingRules(db, ACCOUNT, APP);
    expect(rows.map((row) => row.id)).toEqual(["r1", "r3", "r2"]);
    expect(rows[1]?.channel_name).toBeNull();

    await removeRecordingRule(db, ACCOUNT, "r2");
    expect(await listRecordingRules(db, ACCOUNT, APP)).toHaveLength(2);
  });
});
