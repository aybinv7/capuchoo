import type { AppIconSource, Environment } from "@capuchoo/core";
import type { CloudClient } from "../services/cloud.js";
import { HttpError } from "../utils/http.js";
import type { IconLookup, LocalIcon } from "./app-icon-source.js";

/** What the server says about the app's icon now. */
export interface ServerIcon {
  sha256: string | null;
  source: AppIconSource | null;
  /** True when the app shows an external URL rather than an upload. */
  external: boolean;
  /** The caller's role on the app, when the server reports it. */
  role: string | null;
}

export type IconPlan =
  | { action: "upload"; icon: LocalIcon; reason: string }
  | {
      action: "skip";
      reason: string;
      /** Worth a line on every deploy: the person can act on it. Others show in --dry-run and --json. */
      loud: boolean;
    };

const skip = (reason: string, loud = false): IconPlan => ({ action: "skip", reason, loud });

/**
 * Whether this deploy should send the flavour's icon. One app has one icon but several flavours,
 * often with different artwork, so a deploy sets it only where that cannot flap or overrule
 * anyone: when the app has none, or on prod over an icon a deploy set. One an admin chose in the
 * dashboard is never replaced by a deploy. `explicit` is `capuchoo app icon`, which means it.
 */
export function planIconSync(input: {
  lookup: IconLookup;
  server: ServerIcon;
  environment: Environment;
  explicit: boolean;
}): IconPlan {
  const { lookup, server, environment, explicit } = input;
  const hasIcon = Boolean(server.sha256) || server.external;

  if (!lookup.found) return skip(lookup.reason, explicit || lookup.kind === "unusable" || !hasIcon);
  const { icon } = lookup;

  if (server.role !== null && server.role !== "admin")
    return skip(
      `setting the app icon needs the admin role on this app (you have ${server.role})`,
      explicit,
    );
  if (server.sha256 === icon.sha256) return skip(`unchanged (${icon.file})`, explicit);
  if (explicit) return { action: "upload", icon, reason: "requested" };
  if (!hasIcon) return { action: "upload", icon, reason: "the app has no icon yet" };
  if (server.source === "dashboard")
    return skip("the app's icon was set in the dashboard; capuchoo app icon replaces it");
  if (server.external)
    return skip("the app shows an external icon URL; capuchoo app icon replaces it");
  if (environment !== "prod")
    return skip(`the app icon follows the prod flavour; this is a ${environment} deploy`);
  return { action: "upload", icon, reason: "the prod artwork changed" };
}

export function describeIcon(icon: LocalIcon): string {
  return `${icon.info.width}x${icon.info.height} ${icon.info.format.toUpperCase()}, ${Math.round(icon.info.bytes / 1024)} KiB`;
}

/** The server's view of the app's icon, from a serialized app. */
export function serverIcon(
  app:
    | {
        icon_url?: string | null;
        icon_sha256?: string | null;
        icon_source?: AppIconSource | null;
        role?: string | null;
      }
    | undefined,
): ServerIcon {
  const sha256 = app?.icon_sha256 ?? null;
  return {
    sha256,
    source: app?.icon_source ?? null,
    external: !sha256 && Boolean(app?.icon_url),
    role: app?.role ?? null,
  };
}

export type IconUploadResult = { ok: true; changed: boolean } | { ok: false; reason: string };

/** Sends the icon. Never throws: an icon is not worth failing a release over. */
export async function uploadIcon(
  cloud: CloudClient,
  cloudAppId: string,
  icon: LocalIcon,
): Promise<IconUploadResult> {
  try {
    const result = await cloud.uploadAppIcon(
      cloudAppId,
      { bytes: icon.bytes, contentType: icon.info.contentType },
      "cli",
    );
    return { ok: true, changed: result.changed };
  } catch (error) {
    if (error instanceof HttpError && (error.status === 403 || error.status === 404))
      return { ok: false, reason: "this credential may not change the app icon (needs app admin)" };
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
}
