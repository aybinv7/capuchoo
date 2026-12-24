import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export interface InstalledPackage {
  packageName: string;
  installed: boolean;
  versionName?: string;
  versionCode?: number;
  lastUpdateTime?: number;
  signingCertSha256?: string;
}

export interface DownloadedFile {
  key: string;
  path: string;
  bytes: number;
  sha256: string;
  packageName: string;
  versionName: string;
  versionCode: number;
  signingCertSha256?: string;
}

export interface LibraryFile {
  key: string;
  ready: boolean;
  path: string | null;
  partialBytes: number;
}

export interface DownloadProgress {
  key: string;
  bytes: number;
  /** -1 when the server sent no length. */
  total: number;
}

export type InstallStatus = "pending_user" | "success" | "aborted" | "conflict" | "failure";

export interface InstallEvent {
  packageName: string | null;
  status: InstallStatus;
  message?: string;
}

/** A tap on a download's notification: open the library, or resume where it stopped. */
export interface DownloadNotificationAction {
  action: "open" | "resume";
  key: string;
}

/** The reasons a download call rejects with, as the plugin's `code`. */
export type DownloadFailure = "expired" | "checksum" | "cancelled" | "failed";

interface CapuchooDevicePlugin {
  packages(options: { packageNames: string[] }): Promise<{ packages: InstalledPackage[] }>;
  open(options: { packageName: string }): Promise<{ opened: boolean }>;
  /** `title` names the download in its system notification. */
  download(options: {
    key: string;
    url: string;
    expectedSha256?: string;
    title?: string;
  }): Promise<DownloadedFile>;
  cancelDownload(options: { key: string }): Promise<void>;
  deleteDownload(options: { key: string }): Promise<{ deleted: boolean }>;
  files(options: { keys: string[] }): Promise<{ files: LibraryFile[]; freeBytes: number }>;
  install(options: { key: string }): Promise<void>;
  /**
   * Opens Android's share sheet with a downloaded APK, called `fileName` on the other side. Rejects
   * with `missing` when the file is no longer in the library.
   */
  shareFile(options: { key: string; fileName: string; title?: string }): Promise<void>;
  uninstall(options: { packageName: string }): Promise<{ uninstalled: boolean }>;
  canInstall(): Promise<{ allowed: boolean }>;
  pushConfigured(): Promise<{ configured: boolean }>;
  openInstallSettings(): Promise<void>;
  addListener(
    event: "downloadProgress",
    listener: (progress: DownloadProgress) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    event: "installStatus",
    listener: (event: InstallEvent) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    event: "downloadAction",
    listener: (event: DownloadNotificationAction) => void,
  ): Promise<PluginListenerHandle>;
}

/**
 * `CapuchooDevice`, in `android/app/src/main/java/com/ayb/capuchoo/device/`. Android only: in a
 * browser every call rejects, and callers check `deviceAvailable()` first rather than catching.
 */
export const CapuchooDevice = registerPlugin<CapuchooDevicePlugin>("CapuchooDevice");

export function deviceAvailable(): boolean {
  return Capacitor.getPlatform() === "android";
}

/** The installed app is older than this web bundle and its plugin has no such method yet. */
export function isUnimplemented(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === "UNIMPLEMENTED";
}

/** The plugin's rejection code, when the error came from it. */
export function failureCode(error: unknown): DownloadFailure | "missing" | null {
  const code = (error as { code?: unknown } | null)?.code;
  return code === "expired" ||
    code === "checksum" ||
    code === "cancelled" ||
    code === "failed" ||
    code === "missing"
    ? code
    : null;
}
