import type { DownloadTable } from "@/shared/database/schema";
import type { InstalledPackage } from "@/shared/native/device";
import type { LiveProgress } from "./downloadBridge";

type Row = Pick<
  DownloadTable,
  "status" | "bytes" | "expected_bytes" | "error" | "version_code" | "signing_cert_sha256"
>;

/**
 * Where one build stands on this phone, from the download row, the live progress and what Android
 * reports installed. Download and install are separate axes, so this names both: a file can be
 * ready while the same build is already installed, or while a build signed by another key is.
 */
export type DownloadState =
  | { kind: "none" }
  | { kind: "downloading"; ratio: number | null; bytes: number }
  | { kind: "paused"; bytes: number }
  | { kind: "failed"; reason: "checksum" | "missing" | "other"; message: string | null }
  | { kind: "ready"; install: InstallRelation };

export type InstallRelation =
  | "absent"
  | "this"
  | "older"
  | "newer"
  /** Installed with another signing certificate: Android refuses an update until it is removed. */
  | "conflict";

export function relationTo(
  row: Pick<Row, "version_code" | "signing_cert_sha256">,
  installed: InstalledPackage | undefined,
): InstallRelation {
  if (!installed?.installed) return "absent";
  if (
    row.signing_cert_sha256 &&
    installed.signingCertSha256 &&
    row.signing_cert_sha256.toLowerCase() !== installed.signingCertSha256.toLowerCase()
  )
    return "conflict";
  const code = installed.versionCode ?? 0;
  if (code === row.version_code) return "this";
  return code < row.version_code ? "older" : "newer";
}

export function downloadState(
  row: Row | null,
  live: LiveProgress | undefined,
  installed: InstalledPackage | undefined,
): DownloadState {
  if (!row) return { kind: "none" };
  switch (row.status) {
    case "queued":
    case "downloading": {
      const bytes = live?.bytes ?? row.bytes;
      const total = live && live.total > 0 ? live.total : row.expected_bytes;
      return { kind: "downloading", bytes, ratio: total > 0 ? Math.min(1, bytes / total) : null };
    }
    case "paused":
      return { kind: "paused", bytes: row.bytes };
    case "failed":
      return {
        kind: "failed",
        reason:
          row.error === "checksum" ? "checksum" : row.error === "missing" ? "missing" : "other",
        message: row.error === "checksum" || row.error === "missing" ? null : row.error,
      };
    case "ready":
      return { kind: "ready", install: relationTo(row, installed) };
  }
}
