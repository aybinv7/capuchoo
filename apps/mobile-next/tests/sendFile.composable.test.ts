import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { effectScope, nextTick, ref, shallowRef, type EffectScope } from "vue";
import type { DownloadRequest } from "../src/shared/downloads/downloadBridge.js";

const row = shallowRef<Record<string, unknown> | null>(null);
const visibility = ref<"visible" | "hidden">("visible");
const share = vi.fn(async () => {});
const download = vi.fn();
const cancel = vi.fn();
const show = vi.fn(async () => {});

vi.mock("@vueuse/core", async (original) => ({
  ...(await original<typeof import("@vueuse/core")>()),
  useDocumentVisibility: () => visibility,
}));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("@cavulsqa/m3e-vue", () => ({ useSnackbar: () => ({ show }) }));
vi.mock("@/shared/database", () => ({
  getDatabase: () => ({ db: null }),
  useReactiveQuery: () => ({ data: row }),
}));
vi.mock("@/shared/composables/api/useApiFailure", () => ({
  useApiFailure: () => ({ describe: (error: Error) => error.message }),
}));
vi.mock("@/shared/downloads/useDownloadControls", () => ({
  useDownloadControls: () => ({ download, cancel }),
}));
vi.mock("@/shared/downloads/downloadBridge", () => ({
  downloadProgress: ref(new Map()),
  downloads: { share },
  fileKey: (key: { accountId: string; artefactId: string }) => `${key.accountId}|${key.artefactId}`,
}));
vi.mock("@/shared/native/device", () => ({
  deviceAvailable: () => true,
  failureCode: (error: { code?: string }) => error.code ?? null,
  isUnimplemented: (error: { code?: string }) => error.code === "UNIMPLEMENTED",
}));

const { useSendFile } = await import("../src/shared/sharing/useSendFile.js");

const request = (artefactId: string): DownloadRequest => ({
  accountId: "a",
  artefactId,
  appId: "app",
  appName: "Lemma",
  bundleId: "com.lemma",
  versionName: "1.4.2",
  versionCode: 142,
  flavour: null,
  expectedSha256: null,
  expectedBytes: 10,
});
const saved = (status: string, artefactId = "n1") => ({
  artefact_id: artefactId,
  status,
  bytes: 0,
  expected_bytes: 10,
  error: null,
  version_code: 142,
  signing_cert_sha256: null,
});

let scope: EffectScope;
const file = shallowRef<DownloadRequest | null>(null);
function setup() {
  scope = effectScope();
  const sender = scope.run(() => useSendFile(file));
  if (!sender) throw new Error("no composable");
  return sender;
}

async function become(status: string) {
  row.value = saved(status);
  await nextTick();
}

beforeEach(() => {
  file.value = request("n1");
  row.value = null;
  visibility.value = "visible";
});
afterEach(() => {
  scope.stop();
  vi.clearAllMocks();
});

test("a file already on the phone is shared at once, under a name people recognise", async () => {
  row.value = saved("ready");
  setup().send();
  await nextTick();
  expect(download).not.toHaveBeenCalled();
  expect(share).toHaveBeenCalledExactlyOnceWith(file.value, {
    fileName: "Lemma-1.4.2.apk",
    title: "share.file.title",
  });
});

test("a missing file is downloaded first and shared once, when it is ready", async () => {
  setup().send();
  expect(download).toHaveBeenCalledExactlyOnceWith(file.value);
  await become("downloading");
  expect(share).not.toHaveBeenCalled();
  await become("ready");
  expect(share).toHaveBeenCalledOnce();
  await become("downloading");
  await become("ready");
  expect(share).toHaveBeenCalledOnce();
});

test("a download already running is waited for, not started again", async () => {
  row.value = saved("downloading");
  setup().send();
  expect(download).not.toHaveBeenCalled();
  await become("ready");
  expect(share).toHaveBeenCalledOnce();
});

test.each([
  ["the download is paused", (sender: ReturnType<typeof setup>) => sender.pause()],
  ["the sheet is closed", (sender: ReturnType<typeof setup>) => sender.forget()],
  ["the app goes to the background", () => (visibility.value = "hidden")],
  ["something else is picked", () => (file.value = request("n2"))],
])("nothing opens by itself once %s", async (_, leave) => {
  const sender = setup();
  sender.send();
  await become("downloading");
  leave(sender);
  await nextTick();
  visibility.value = "visible";
  file.value = request("n1");
  await become("ready");
  expect(share).not.toHaveBeenCalled();
});

test("a failed download is not shared by a later, unrelated one", async () => {
  setup().send();
  await become("failed");
  await become("ready");
  expect(share).not.toHaveBeenCalled();
});

test("another build's row is never taken for this one's", () => {
  row.value = saved("ready", "n2");
  expect(setup().state.value).toEqual({ kind: "none" });
});

test("an installed app too old to share files says to update it", async () => {
  row.value = saved("ready");
  share.mockRejectedValueOnce(Object.assign(new Error("no"), { code: "UNIMPLEMENTED" }));
  setup().send();
  await vi.waitFor(() => expect(show).toHaveBeenCalledWith({ message: "share.file.needsUpdate" }));
});
