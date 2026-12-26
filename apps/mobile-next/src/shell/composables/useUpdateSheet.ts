import { App } from "@capacitor/app";
import { selfUpdates } from "@/app/selfUpdate.config";
import { findSelfDownload } from "@/domains/downloads/downloads.repository";
import { getDatabase, useReactiveQuery } from "@/shared/database";
import {
  downloadProgress,
  fileKey,
  type DownloadKey,
  type DownloadRequest,
} from "@/shared/downloads/downloadBridge";
import { downloadState, type DownloadState } from "@/shared/downloads/downloadState";
import { installEvents } from "@/shared/downloads/installEvents";
import { selfArtefactId } from "@/shared/downloads/selfArtefact";
import { useDownloadControls } from "@/shared/downloads/useDownloadControls";
import { useInstalledPackages } from "@/shared/downloads/useInstalledPackages";
import { deviceAvailable } from "@/shared/native/device";
import { useSession } from "@/shared/session/useSession";
import { selfUpdate } from "@/shared/updates/selfUpdate";

/**
 * Where an update stands, and so the one thing to do next. `blocked` is a file Android will not
 * install over this app: it is signed with another key.
 */
export type UpdateStep =
  | "nothing"
  | "offer"
  | "working"
  | "paused"
  | "failed"
  | "install"
  | "waiting"
  | "blocked";

const STEP_OF: Record<DownloadState["kind"], UpdateStep> = {
  none: "offer",
  downloading: "working",
  paused: "paused",
  failed: "failed",
  ready: "install",
};

/**
 * The update sheet's state and its one action. A web bundle is the updater's own download; a
 * native version is a row of the download queue, so closing the sheet, leaving the app or losing
 * it changes nothing. Reads `download`.
 */
export function useUpdateSheet() {
  const session = useSession();
  const controls = useDownloadControls();
  const status = selfUpdate.status;
  const offer = computed(() => status.value.offer);
  const apk = computed(() => offer.value?.apk ?? null);

  const query = useReactiveQuery(
    async () => (apk.value ? findSelfDownload(getDatabase().db, apk.value.code) : null),
    { tables: ["download"], queryKey: () => ["shell:selfDownload", apk.value?.code ?? null] },
  );
  const row = computed(() => query.data.value ?? null);
  const packageName = computed(() => row.value?.package_name ?? null);
  const installed = useInstalledPackages(() => (packageName.value ? [packageName.value] : []));

  const ownPackage = ref<string | null>(null);
  if (deviceAvailable())
    App.getInfo()
      .then((info) => (ownPackage.value = info.id))
      .catch((error: unknown) => console.warn("[self-update] own package unknown", error));

  const key = computed<DownloadKey | null>(() => {
    const accountId = row.value?.account_id ?? session.accountId.value;
    return apk.value && accountId
      ? { accountId, artefactId: selfArtefactId(apk.value.code) }
      : null;
  });
  const state = computed(() =>
    downloadState(
      row.value,
      key.value ? downloadProgress.value.get(fileKey(key.value)) : undefined,
      packageName.value ? installed.packages.value.get(packageName.value) : undefined,
    ),
  );

  const step = computed<UpdateStep>(() => {
    if (!offer.value) return "nothing";
    if (offer.value.kind === "bundle") {
      if (status.value.applying) return "working";
      return status.value.problem?.kind === "refused" ? "failed" : "offer";
    }
    if (state.value.kind !== "ready") return STEP_OF[state.value.kind];
    if (state.value.install === "conflict") return "blocked";
    return key.value && installEvents.pending.value === fileKey(key.value) ? "waiting" : "install";
  });

  const ratio = computed<number | null>(() => {
    if (offer.value?.kind === "bundle") return status.value.progress;
    const now = state.value;
    if (now.kind === "downloading") return now.ratio;
    if (now.kind === "paused" && apk.value?.bytes) return Math.min(1, now.bytes / apk.value.bytes);
    return now.kind === "ready" ? 1 : 0;
  });
  const bytes = computed(() =>
    state.value.kind === "downloading" || state.value.kind === "paused" ? state.value.bytes : null,
  );

  /** Android's answer to the install asked for here; one from before the sheet's is not repeated. */
  const before = shallowRef(installEvents.last.value);
  const refusedInstall = computed(() => {
    const last = installEvents.last.value;
    if (!last || last === before.value) return null;
    return last.status === "failure" || last.status === "conflict" ? (last.message ?? "") : null;
  });

  const request = computed<DownloadRequest | null>(() => {
    if (!offer.value || !apk.value || !key.value) return null;
    return {
      ...key.value,
      appId: "capuchoo",
      appName: "Capuchoo",
      bundleId: selfUpdates.bundleId,
      versionName: offer.value.version,
      versionCode: apk.value.code,
      flavour: null,
      expectedSha256: apk.value.sha256,
      expectedBytes: apk.value.bytes,
    };
  });

  function act(): void {
    switch (step.value) {
      case "nothing":
        void selfUpdate.check().catch(warn);
        return;
      case "working":
        if (key.value) controls.cancel(key.value);
        return;
      case "install":
        before.value = installEvents.last.value;
        if (key.value) void controls.install(key.value);
        return;
      case "offer":
      case "paused":
      case "failed":
        if (request.value) controls.download(request.value);
        else if (offer.value?.kind === "bundle") void selfUpdate.restart().catch(warn);
        return;
      default:
    }
  }

  function warn(error: unknown): void {
    console.warn("[self-update] the updater could not be asked", error);
  }

  return {
    open: selfUpdate.open,
    close: selfUpdate.close,
    status,
    offer,
    step,
    state,
    ratio,
    bytes,
    refusedInstall,
    /** A native version is kept by an account's row, so one has to be signed in to hold it. */
    signedOut: computed(() => apk.value !== null && key.value === null),
    /** The file is another package than this app, so Android adds a second Capuchoo. */
    separate: computed(
      () =>
        step.value === "install" &&
        ownPackage.value !== null &&
        packageName.value !== null &&
        packageName.value !== ownPackage.value,
    ),
    act,
  };
}
