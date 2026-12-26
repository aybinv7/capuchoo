// @vitest-environment happy-dom
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { createApp, h, nextTick, type App, type Component } from "vue";
import { createI18n } from "vue-i18n";
import en from "../src/locales/en.json";
import type { ServerRecording } from "../src/shared/api/types.js";
import { reportSelfUpdate } from "../src/shared/updates/selfUpdate.js";

const copy = vi.hoisted(() => vi.fn<(text: string, what: string) => Promise<void>>());

vi.mock("@/shared/composables/clipboard/useCopy", () => ({ useCopy: () => ({ copy }) }));
vi.mock("../src/modules/devices/composables/useDeviceChoices", async () => {
  const { ref } = await import("vue");
  return {
    useDeviceChoices: () => ({
      versions: ref([{ version: "1.2.0", count: 7 }]),
      channels: ref([{ id: "c1", name: "production", count: 9 }]),
    }),
  };
});

const { default: AboutThisApp } =
  await import("../src/modules/settings/components/AboutThisApp.vue");
const { default: AdoptionRow } = await import("../src/modules/overview/components/AdoptionRow.vue");
const { default: DeviceRefine } =
  await import("../src/modules/devices/components/DeviceRefine.vue");
const { default: PersonCard } = await import("../src/shared/components/identity/PersonCard.vue");
const { default: SessionIdentity } =
  await import("../src/modules/sessions/components/SessionIdentity.vue");
const { default: SessionInfoSheet } =
  await import("../src/modules/sessions/components/SessionInfoSheet.vue");
const { default: SessionRow } = await import("../src/shared/components/sessions/SessionRow.vue");
const { default: StatTile } = await import("../src/shared/components/catalog/StatTile.vue");

let app: App | null = null;

async function mount(component: Component, props: Record<string, unknown>): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  app = createApp({ render: () => h(component, props) });
  app.use(createI18n({ legacy: false, locale: "en", messages: { en } }));
  app.mount(host);
  await nextTick();
  await nextTick();
  return host;
}

afterEach(() => {
  app?.unmount();
  app = null;
  document.body.replaceChildren();
  copy.mockClear();
});

const session = {
  id: "s1",
  device_uuid: "u1",
  device_id: "phone-1",
  platform: "android",
  version_name: "1.2.0",
  version_code: 12,
  channel: "production",
  start: "error",
  note: null,
  device: { manufacturer: "Xiaomi", osVersion: "14" },
  started_at: "2026-12-26T10:00:00.000Z",
  ended_at: "2026-12-26T10:01:00.000Z",
  duration_ms: 60_000,
  segment_count: 1,
  size_bytes: 100,
  error_count: 1,
  finished: true,
  live: false,
} satisfies ServerRecording;

describe("the person on a phone", () => {
  test("a session's row is headed by the person, with the phone under them", async () => {
    const row = { ...session, device: JSON.stringify({ model_name: "Redmi Note 14" }), live: 0 };
    const named = await mount(SessionRow, {
      session: { ...row, owner_attributes: '{"name":"Amina B."}' },
    });
    expect(named.textContent).toMatch(/Amina B\..*Redmi Note 14/s);
    app?.unmount();
    const unnamed = await mount(SessionRow, { session: row });
    expect(unnamed.textContent).toContain("Redmi Note 14");
  });

  test("name and email are each copied by a tap", async () => {
    const host = await mount(PersonCard, {
      owner: { name: "Amina B.", email: "amina@acme.test" },
    });
    const buttons = [...host.querySelectorAll("button")];
    expect(buttons).toHaveLength(2);
    for (const button of buttons) button.click();
    expect(copy.mock.calls).toEqual([
      ["Amina B.", "Name"],
      ["amina@acme.test", "Email"],
    ]);
  });

  test("the line under the replay names them and opens the details", async () => {
    const onOpen = vi.fn<() => void>();
    const host = await mount(SessionIdentity, {
      person: "Amina B.",
      phone: "Redmi Note 14",
      onOpen,
    });
    const button = host.querySelector("button")!;
    expect(button.getAttribute("aria-label")).toBe("Details: Amina B. · Redmi Note 14");
    button.click();
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  test("the details hold the person, the phone and everything else the app attached", async () => {
    await mount(SessionInfoSheet, {
      open: true,
      title: "Redmi Note 14",
      session,
      owner: { name: "Amina B.", email: "amina@acme.test" },
      attributes: [["shop", "Oran"]],
      canAssist: true,
    });
    const text = document.body.textContent;
    for (const shown of ["Amina B.", "amina@acme.test", "Redmi Note 14", "shop", "Oran"])
      expect(text).toContain(shown);
  });
});

describe("cards that open", () => {
  test("a tile is a button only when it opens something", async () => {
    const onOpen = vi.fn<() => void>();
    const tile = { label: "Active today", value: "10", onOpen };
    const open = await mount(StatTile, { ...tile, clickable: true });
    open.querySelector("button")!.click();
    expect(onOpen).toHaveBeenCalledTimes(1);
    app?.unmount();
    const plain = await mount(StatTile, tile);
    expect(plain.querySelector("button")).toBeNull();
    expect(plain.textContent).toContain("10");
  });

  test("a version opens its devices, the older ones gathered open nothing", async () => {
    const onOpen = vi.fn<(version: string) => void>();
    const row = { ink: "bg-outline", leading: false, onOpen };
    const version = await mount(AdoptionRow, {
      ...row,
      slice: { version: "1.2.0", devices: 7, share: 0.7 },
    });
    version.querySelector("button")!.click();
    expect(onOpen).toHaveBeenCalledWith("1.2.0");
    app?.unmount();
    const others = await mount(AdoptionRow, {
      ...row,
      slice: { version: null, devices: 3, share: 0.3 },
    });
    expect(others.querySelector("button")).toBeNull();
  });

  test("the devices list says what it was opened on", async () => {
    const host = await mount(DeviceRefine, {
      refine: { activeDays: 1, channelId: "c1", version: "0.9.0" },
    });
    for (const shown of ["Active today", "production", "v0.9.0"])
      expect(host.textContent).toContain(shown);
  });
});

describe("Capuchoo's own version", () => {
  test("the channel, the version and the check are there once updates are set up", async () => {
    reportSelfUpdate({ supported: false, channel: null });
    const bare = await mount(AboutThisApp, {});
    expect(bare.textContent).not.toContain("Check for updates");
    app?.unmount();

    reportSelfUpdate({
      supported: true,
      channel: "dev",
      version: "0.6.0",
      native: { version: "0.5.0", code: 5 },
      checkedAt: Date.now(),
    });
    const host = await mount(AboutThisApp, {});
    for (const shown of ["Check for updates", "Up to date", "dev", "0.6.0", "0.5.0 (5)"])
      expect(host.textContent).toContain(shown);

    reportSelfUpdate({
      offer: { kind: "bundle", version: "0.6.1", required: false, notes: null, apk: null },
    });
    await nextTick();
    expect(host.textContent).toContain("Capuchoo 0.6.1 is available");
    expect(host.textContent).toContain("See update");
  });
});
