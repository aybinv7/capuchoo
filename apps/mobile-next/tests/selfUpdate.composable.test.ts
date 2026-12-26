import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { effectScope, nextTick, ref, shallowRef, type EffectScope } from "vue";
import {
  provideSelfUpdate,
  reportSelfUpdate,
  selfUpdate,
} from "../src/shared/updates/selfUpdate.js";

const running = vi.hoisted(() => ({ bundle: "builtin", channel: "dev" }));

vi.mock("vue-i18n", async () => {
  const { ref: reference } = await import("vue");
  const t = (key: string, params?: Record<string, unknown>) =>
    params ? `${key} ${Object.values(params).join(" ")}` : key;
  return { useI18n: () => ({ t, locale: reference("en") }) };
});
vi.mock("@cavulsqa/m3e-vue", () => ({ useHaptics: () => ({ confirm: () => {} }) }));
vi.mock("@capuchoo/updater", () => ({
  getBundleVersion: async () => running.bundle,
  getBuiltinVersion: async () => "0.6.0",
  getVersionCode: async () => 6,
  getServedChannel: async () => running.channel,
}));

const { useUpdateRow } = await import("../src/modules/settings/composables/useUpdateRow.js");
const { useSelfUpdateStatus } = await import("../src/shell/composables/useSelfUpdateStatus.js");

const IDLE = {
  supported: true,
  checking: false,
  applying: false,
  progress: 0,
  checkedAt: null,
  offer: null,
  problem: null,
} as const;
const offer = {
  kind: "bundle",
  version: "0.6.1",
  required: false,
  notes: null,
  apk: null,
} as const;
const ACTIONS = { check: async () => {}, restart: async () => {}, link: async () => "" };

let scope: EffectScope;
beforeEach(() => {
  scope = effectScope();
  reportSelfUpdate(IDLE);
  selfUpdate.close();
});
afterEach(() => scope.stop());

describe("the update row", () => {
  test("a tap checks, and once something is waiting it opens the update sheet instead", async () => {
    const check = vi.fn<() => Promise<void>>(async () => {});
    provideSelfUpdate({ ...ACTIONS, check });
    const row = scope.run(() => useUpdateRow())!;
    expect(row.supporting.value).toBe("selfUpdate.never");

    await row.act();
    expect(check).toHaveBeenCalledTimes(1);

    reportSelfUpdate({ checkedAt: Date.now() });
    expect(row.supporting.value).toBe("selfUpdate.current now");

    reportSelfUpdate({ offer });
    expect(row.headline.value).toBe("selfUpdate.available 0.6.1");
    expect(row.supporting.value).toBe("selfUpdate.howBundle");
    await row.act();
    expect(selfUpdate.open.value).toBe(true);
    expect(check).toHaveBeenCalledTimes(1);
  });

  test("a tap while it is already checking does nothing", async () => {
    const check = vi.fn<() => Promise<void>>(async () => {});
    provideSelfUpdate({ ...ACTIONS, check });
    const row = scope.run(() => useUpdateRow())!;
    reportSelfUpdate({ checking: true });
    await row.act();
    expect(check).not.toHaveBeenCalled();
    expect(selfUpdate.open.value).toBe(false);
  });

  test("a waiting update stays on offer when a later check gets no answer", () => {
    const row = scope.run(() => useUpdateRow())!;
    reportSelfUpdate({ offer, problem: { kind: "unreachable", detail: "timeout" } });
    expect(row.state.value).toBe("offer");
    reportSelfUpdate({ problem: { kind: "refused", detail: "bad signature" } });
    expect(row.supporting.value).toBe("selfUpdate.refused bad signature");
  });

  test("a failed check is never shown as up to date, and can be tried again", async () => {
    const check = vi.fn<() => Promise<void>>(async () => {
      throw new Error("the updater did not start");
    });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    provideSelfUpdate({ ...ACTIONS, check });
    const row = scope.run(() => useUpdateRow())!;
    reportSelfUpdate({ checkedAt: 1, problem: { kind: "unreachable", detail: "timeout" } });
    expect(row.supporting.value).toBe("selfUpdate.unreachable");
    await expect(row.act()).resolves.toBeUndefined();
    expect(check).toHaveBeenCalledTimes(1);
  });
});

describe("what the updater knows", () => {
  function fakeUpdater() {
    return {
      currentUpdate: shallowRef<{ kind: string; version: string; required: boolean } | null>(null),
      isChecking: ref(false),
      isDownloading: ref(false),
      progress: ref({ loaded: 0, total: 0, percent: 0 }),
      error: ref<string | null>(null),
      lastCheckError: ref<string | null>(null),
      state: ref<{ lastCheckedAt: number | null }>({ lastCheckedAt: null }),
    };
  }

  test("the running version is the bundle's once one is applied, and the channel follows the server", async () => {
    const updater = fakeUpdater();
    scope.run(() => useSelfUpdateStatus(updater as never));
    await vi.waitFor(() => expect(selfUpdate.status.value.native).not.toBeNull());
    expect(selfUpdate.status.value).toMatchObject({
      version: "0.6.0",
      native: { version: "0.6.0", code: 6 },
      channel: "dev",
    });

    running.bundle = "0.6.1";
    running.channel = "staging";
    updater.state.value = { lastCheckedAt: 5 };
    await vi.waitFor(() => expect(selfUpdate.status.value.channel).toBe("staging"));
    expect(selfUpdate.status.value).toMatchObject({ version: "0.6.1", checkedAt: 5 });
  });

  test("an offer, a refusal and silence are told apart", async () => {
    const updater = fakeUpdater();
    scope.run(() => useSelfUpdateStatus(updater as never));
    updater.currentUpdate.value = { kind: "native", version: "0.7.0", required: true };
    updater.lastCheckError.value = "timeout";
    await nextTick();
    expect(selfUpdate.status.value.offer).toMatchObject({
      kind: "native",
      version: "0.7.0",
      required: true,
    });
    expect(selfUpdate.status.value.problem).toEqual({ kind: "unreachable", detail: "timeout" });
    updater.error.value = "bad signature";
    await nextTick();
    expect(selfUpdate.status.value.problem?.kind).toBe("refused");
  });

  test("a build older than the web version running is not an update", async () => {
    running.bundle = "0.6.0";
    const updater = fakeUpdater();
    scope.run(() => useSelfUpdateStatus(updater as never));
    await vi.waitFor(() => expect(selfUpdate.status.value.version).toBe("0.6.0"));
    updater.currentUpdate.value = { kind: "native", version: "0.5.0", required: false };
    await nextTick();
    expect(selfUpdate.status.value.offer).toBeNull();
    updater.currentUpdate.value = { kind: "native", version: "0.7.0", required: false };
    await nextTick();
    expect(selfUpdate.status.value.offer?.version).toBe("0.7.0");
  });
});
