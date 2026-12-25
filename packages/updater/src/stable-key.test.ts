import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const mocks = vi.hoisted(() => ({
  platform: "android",
  device: null as { getId: () => Promise<{ identifier: string }> } | null,
}));

vi.mock("@capacitor/core", () => ({ Capacitor: { getPlatform: () => mocks.platform } }));
vi.mock("@capacitor/app", () => ({ App: { getInfo: async () => ({ id: "com.acme.app" }) } }));
vi.mock("./optional-plugins.js", () => ({ diagnosticPlugins: { device: () => mocks.device } }));

const { getStableKey, stableKeyOf } = await import("./stable-key.js");

const ANDROID_ID = "4f1d2c3b4a596877";

beforeEach(() => {
  mocks.platform = "android";
  mocks.device = { getId: async () => ({ identifier: ANDROID_ID }) };
});

describe("stableKeyOf", () => {
  it("is the same for every install of one app, and different for another app", () => {
    const key = stableKeyOf("com.acme.app", ANDROID_ID);
    expect(key).toBe(createHash("sha256").update(`com.acme.app:${ANDROID_ID}`).digest("hex"));
    expect(stableKeyOf("com.acme.app", ` ${ANDROID_ID.toUpperCase()} `)).toBe(key);
    expect(stableKeyOf("com.acme.app.dev", ANDROID_ID)).not.toBe(key);
  });

  it("refuses ids that many phones share", () => {
    for (const id of ["", "unknown", "0000000000000000", "9774d56d682e549c"])
      expect(stableKeyOf("com.acme.app", id)).toBeUndefined();
    expect(stableKeyOf("", ANDROID_ID)).toBeUndefined();
  });
});

describe("getStableKey", () => {
  it("hashes the platform id with the installed bundle identifier", async () => {
    expect(await getStableKey()).toBe(stableKeyOf("com.acme.app", ANDROID_ID));
  });

  it("is absent off Android, without the plugin, and when the plugin fails", async () => {
    mocks.platform = "ios";
    expect(await getStableKey()).toBeUndefined();
    mocks.platform = "android";
    mocks.device = { getId: () => Promise.reject(new Error("unavailable")) };
    expect(await getStableKey()).toBeUndefined();
    mocks.device = null;
    expect(await getStableKey()).toBeUndefined();
  });
});
