import { readonly, shallowRef } from "vue";
import type { Environment } from "@/shared/database/schema";

export interface DownloadRequest {
  accountId: string;
  artefactId: string;
  appId: string;
  appName: string;
  bundleId: string;
  versionName: string;
  versionCode: number;
  flavour: Environment | null;
  expectedSha256: string | null;
  expectedBytes: number;
}

export interface DownloadKey {
  accountId: string;
  artefactId: string;
}

export interface DownloadActions {
  start: (request: DownloadRequest) => Promise<void>;
  cancel: (key: DownloadKey) => Promise<void>;
  remove: (key: DownloadKey) => Promise<void>;
  install: (key: DownloadKey) => Promise<void>;
  share: (key: DownloadKey, file: SharedFile) => Promise<void>;
}

/** How a downloaded APK introduces itself in the share sheet and to the person who gets it. */
export interface SharedFile {
  fileName: string;
  title: string;
}

export interface LiveProgress {
  bytes: number;
  total: number;
}

/** Thrown when the person has not let this app install others; the caller explains it. */
export class InstallPermissionError extends Error {
  constructor() {
    super("install permission");
  }
}

let actions: DownloadActions | null = null;
const progress = shallowRef<ReadonlyMap<string, LiveProgress>>(new Map());

/** The plugin's file key: artefact ids are unique per server, not across servers. */
export function fileKey(key: DownloadKey): string {
  return `${key.accountId}|${key.artefactId}`;
}

/**
 * Modules start, cancel, delete and install downloads; the shell owns how. Inverting it here keeps
 * modules free of the shell while the library, the build page and the inbox all drive one queue.
 */
export function provideDownloads(next: DownloadActions): void {
  actions = next;
}

function handler(): DownloadActions {
  if (!actions) throw new Error("no download handler is provided yet");
  return actions;
}

export const downloads = {
  start: (request: DownloadRequest) => handler().start(request),
  cancel: (key: DownloadKey) => handler().cancel(key),
  remove: (key: DownloadKey) => handler().remove(key),
  install: (key: DownloadKey) => handler().install(key),
  share: (key: DownloadKey, file: SharedFile) => handler().share(key, file),
};

/**
 * Bytes in flight, by file key. Live only while a download runs - the persisted count is the
 * `download` row's - so a screen shows motion without a database write per progress event.
 */
export const downloadProgress = readonly(progress);

export function reportProgress(key: string, next: LiveProgress | null): void {
  const map = new Map(progress.value);
  if (next) map.set(key, next);
  else map.delete(key);
  progress.value = map;
}
