import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { effectScope, nextTick, ref, shallowRef, type EffectScope } from "vue";
import type { ResolvedUpdate } from "@capuchoo/core";
import { reportSelfUpdate, selfUpdate } from "../src/shared/updates/selfUpdate.js";

const show = vi.hoisted(() => vi.fn<(options: unknown) => Promise<string>>());
const verify = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<string>>());
const held = vi.hoisted(() => ({ updater: null as unknown }));

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("@cavulsqa/m3e-vue", () => ({ useSnackbar: () => ({ show }) }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock("@/app/selfUpdate.config", () => ({ selfUpdates: { enabled: true, channel: "dev" } }));
vi.mock("@/shared/native/cookies", () => ({ clearCookies: async () => {} }));
vi.mock("../src/shell/composables/useSelfDownloadCleanup", () => ({
  useSelfDownloadCleanup: () => {},
}));
vi.mock("@capuchoo/updater/vue", () => ({ useUpdater: () => held.updater }));
vi.mock("@capuchoo/updater", () => ({
  getBundleVersion: async () => "0.6.0",
  getBuiltinVersion: async () => "0.4.0",
  getVersionCode: async () => 4,
  getServedChannel: async () => "dev",
  getPlatform: () => "android",
  getUpdaterConfig: () => ({}),
  verifyUpdateSignature: verify,
}));

const { useSelfUpdateHandler } = await import("../src/shell/composables/useSelfUpdateHandler.js");

const apk = (version: string, versionCode: number, required = false): ResolvedUpdate => ({
  kind: "native",
  version,
  versionCode,
  required,
  downloadUrl: `https://files.test/${versionCode}`,
});

function fakeUpdater() {
  let next: ResolvedUpdate | null = null;
  const currentUpdate = shallowRef<ResolvedUpdate | null>(null);
  return {
    currentUpdate,
    isChecking: ref(false),
    isDownloading: ref(false),
    progress: ref({ loaded: 0, total: 0, percent: 0 }),
    error: ref<string | null>(null),
    lastCheckError: ref<string | null>(null),
    state: ref<{ lastCheckedAt: number | null }>({ lastCheckedAt: null }),
    init: vi.fn<() => Promise<void>>(async () => {}),
    startDownload: vi.fn<() => Promise<void>>(async () => {}),
    check: vi.fn<() => Promise<boolean>>(async () => {
      currentUpdate.value = next;
      return next !== null;
    }),
    serve: (update: ResolvedUpdate | null) => (next = update),
  };
}

let scope: EffectScope;
let updater: ReturnType<typeof fakeUpdater>;

beforeEach(async () => {
  show.mockReset().mockResolvedValue("dismissed");
  verify.mockReset().mockResolvedValue("verified");
  selfUpdate.close();
  reportSelfUpdate({ version: "0.6.0", offer: null, problem: null, native: null });
  updater = fakeUpdater();
  held.updater = updater;
  scope = effectScope();
  scope.run(() => useSelfUpdateHandler());
  await vi.waitFor(() => expect(selfUpdate.status.value.native).not.toBeNull());
});
afterEach(() => scope.stop());

describe("an update of Capuchoo itself", () => {
  test("found in the background, it is announced once and opens from there", async () => {
    show.mockResolvedValue("action");
    updater.currentUpdate.value = apk("0.7.0", 7);
    await vi.waitFor(() => expect(selfUpdate.open.value).toBe(true));
    updater.currentUpdate.value = { ...apk("0.7.0", 7) };
    await nextTick();
    expect(show).toHaveBeenCalledTimes(1);
  });

  test("a build older than what runs is neither announced nor offered", async () => {
    updater.serve(apk("0.5.0", 5));
    await selfUpdate.check();
    expect(selfUpdate.status.value.offer).toBeNull();
    expect(selfUpdate.open.value).toBe(false);
    expect(show).not.toHaveBeenCalled();
  });

  test("found by hand, its sheet opens without a second announcement", async () => {
    updater.serve(apk("0.7.0", 7));
    await selfUpdate.check();
    expect(selfUpdate.open.value).toBe(true);
    expect(show).not.toHaveBeenCalled();
  });

  test("a required one opens its sheet by itself", async () => {
    updater.currentUpdate.value = apk("0.7.0", 7, true);
    await vi.waitFor(() => expect(selfUpdate.open.value).toBe(true));
    expect(show).not.toHaveBeenCalled();
  });

  test("its link is fresh and proven, and refused for a version no longer served", async () => {
    updater.serve(apk("0.7.0", 7));
    await expect(selfUpdate.link("capuchoo:7")).resolves.toBe("https://files.test/7");
    expect(updater.check).toHaveBeenCalledTimes(1);
    expect(verify).toHaveBeenCalledTimes(1);

    await expect(selfUpdate.link("capuchoo:6")).rejects.toThrow("selfUpdate.withdrawn");

    verify.mockRejectedValue(new Error("not signed"));
    await expect(selfUpdate.link("capuchoo:7")).rejects.toThrow("not signed");
  });

  test("a build offered beside a web bundle can still be downloaded", async () => {
    updater.serve({
      kind: "ota",
      version: "0.6.1",
      required: false,
      nativeOffer: apk("0.7.0", 7),
    });
    await expect(selfUpdate.link("capuchoo:7")).resolves.toBe("https://files.test/7");
  });
});
