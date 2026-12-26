// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { createApp, h, nextTick, shallowRef, type App } from "vue";
import { createI18n } from "vue-i18n";
import en from "../src/locales/en.json";
import {
  provideDownloads,
  reportProgress,
  type DownloadActions,
} from "../src/shared/downloads/downloadBridge.js";
import { installEvents } from "../src/shared/downloads/installEvents.js";
import {
  provideSelfUpdate,
  reportSelfUpdate,
  selfUpdate,
} from "../src/shared/updates/selfUpdate.js";

const held = vi.hoisted(() => ({
  row: null as unknown as { value: Record<string, unknown> | null },
  packages: null as unknown as { value: Map<string, unknown> },
  accountId: "acc" as string | null,
}));

vi.mock("@/shared/database", () => ({
  getDatabase: () => ({ db: {} }),
  useReactiveQuery: () => ({ data: held.row }),
}));
vi.mock("@/domains/downloads/downloads.repository", () => ({ findSelfDownload: () => null }));
vi.mock("@/shared/session/useSession", () => ({
  useSession: () => ({
    accountId: {
      get value() {
        return held.accountId;
      },
    },
  }),
}));
vi.mock("@/shared/downloads/useInstalledPackages", () => ({
  useInstalledPackages: () => ({ packages: held.packages }),
}));
vi.mock("@/shared/composables/api/useApiFailure", () => ({
  useApiFailure: () => ({ describe: (error: Error) => error.message }),
}));
vi.mock("@capacitor/app", () => ({ App: { getInfo: async () => ({ id: "com.ayb.capuchoo" }) } }));
vi.mock("@/shared/native/device", async (original) => ({
  ...(await original<object>()),
  deviceAvailable: () => true,
}));

const { default: UpdateSheet } = await import("../src/shell/components/update/UpdateSheet.vue");

const start = vi.fn<DownloadActions["start"]>(async () => {});
const cancel = vi.fn<DownloadActions["cancel"]>(async () => {});
const install = vi.fn<DownloadActions["install"]>(async () => {});
const restart = vi.fn<() => Promise<void>>(async () => {});

const MB = 1024 * 1024;
const native = {
  kind: "native",
  version: "0.7.0",
  required: false,
  notes: "Faster replay",
  apk: { code: 7, bytes: 10 * MB, sha256: null },
} as const;
const row = {
  account_id: "acc",
  artefact_id: "capuchoo:7",
  version_code: 7,
  bytes: 0,
  expected_bytes: 10 * MB,
  error: null,
  package_name: null,
  signing_cert_sha256: null,
};

let app: App;
const text = () => document.body.textContent ?? "";
const button = (label: string) =>
  [...document.querySelectorAll("button")].find((item) => item.textContent?.includes(label));

beforeEach(async () => {
  held.row = shallowRef(null);
  held.packages = shallowRef(new Map());
  held.accountId = "acc";
  for (const mock of [start, cancel, install, restart]) mock.mockClear();
  provideDownloads({ start, cancel, install, remove: async () => {}, share: async () => {} });
  provideSelfUpdate({ check: async () => {}, restart, link: async () => "" });
  reportSelfUpdate({
    supported: true,
    version: "0.6.0",
    applying: false,
    progress: 0,
    checkedAt: 1,
    offer: native,
    problem: null,
  });
  reportProgress("acc|capuchoo:7", null);
  selfUpdate.show();
  const host = document.createElement("div");
  document.body.append(host);
  app = createApp({ render: () => h(UpdateSheet) });
  app.use(createI18n({ legacy: false, locale: "en", messages: { en } }));
  app.mount(host);
  await nextTick();
  await nextTick();
});
afterEach(() => {
  app.unmount();
  selfUpdate.close();
  document.body.replaceChildren();
});

describe("the update sheet for a native version", () => {
  test("says what it is and downloads it through the queue", () => {
    for (const shown of ["0.7.0", "You have 0.6.0", "Faster replay", "You can leave the app"])
      expect(text()).toContain(shown);
    button("Download")!.click();
    expect(start.mock.calls[0]![0]).toMatchObject({
      accountId: "acc",
      artefactId: "capuchoo:7",
      appName: "Capuchoo",
      versionName: "0.7.0",
      expectedBytes: 10 * MB,
    });
  });

  test("shows how far it is and pauses, then resumes the same file", async () => {
    held.row.value = { ...row, status: "downloading" };
    reportProgress("acc|capuchoo:7", { bytes: 4 * MB, total: 10 * MB });
    await nextTick();
    expect(text()).toContain("40%");
    button("Pause")!.click();
    expect(cancel).toHaveBeenCalledWith({ accountId: "acc", artefactId: "capuchoo:7" });

    held.row.value = { ...row, status: "paused", bytes: 4 * MB };
    await nextTick();
    expect(text()).toContain("Paused");
    button("Resume")!.click();
    expect(start).toHaveBeenCalledTimes(1);
  });

  test("installs the finished file, and says when Android refuses it", async () => {
    held.row.value = { ...row, status: "ready", package_name: "com.ayb.capuchoo" };
    held.packages.value = new Map([["com.ayb.capuchoo", { installed: true, versionCode: 4 }]]);
    await nextTick();
    button("Install")!.click();
    expect(install).toHaveBeenCalledWith({ accountId: "acc", artefactId: "capuchoo:7" });
    installEvents.record({ packageName: null, status: "failure", message: "No space left" });
    await nextTick();
    expect(text()).toContain("Android did not install it. No space left");
  });

  test("a file signed with another key is explained, never offered for install", async () => {
    held.row.value = {
      ...row,
      status: "ready",
      package_name: "com.ayb.capuchoo",
      signing_cert_sha256: "bb",
    };
    held.packages.value = new Map([
      ["com.ayb.capuchoo", { installed: true, versionCode: 4, signingCertSha256: "aa" }],
    ]);
    await nextTick();
    expect(text()).toContain("signed with another key");
    expect(button("Install")).toBeUndefined();
  });

  test("a build of another package says it installs next to this one", async () => {
    held.row.value = { ...row, status: "ready", package_name: "com.ayb.capuchoo.other" };
    await nextTick();
    expect(text()).toContain("second Capuchoo");
    expect(button("Install")).toBeDefined();
  });
});

describe("the update sheet for a web bundle", () => {
  test("updates and restarts, with its progress on the way", async () => {
    reportSelfUpdate({
      offer: { kind: "bundle", version: "0.6.1", required: false, notes: null, apk: null },
    });
    await nextTick();
    button("Update and restart")!.click();
    expect(restart).toHaveBeenCalledTimes(1);

    reportSelfUpdate({ applying: true, progress: 0.5 });
    await nextTick();
    expect(text()).toContain("50%");
    expect(button("Update and restart")).toBeUndefined();

    reportSelfUpdate({ applying: false, problem: { kind: "refused", detail: "no link" } });
    await nextTick();
    expect(text()).toContain("no link");
    button("Try again")!.click();
    expect(restart).toHaveBeenCalledTimes(2);
  });

  test("with nothing on offer it says so and can check", async () => {
    reportSelfUpdate({ offer: null });
    await nextTick();
    expect(text()).toContain("Capuchoo is up to date.");
    expect(button("Check for updates")).toBeDefined();
  });
});
