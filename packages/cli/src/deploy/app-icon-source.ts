import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { APP_ICON_LIMITS, inspectAppIcon, type AppIconInfo } from "@capuchoo/core";

/**
 * The files in a flavour's asset directory that can stand for the app, best first. `icon-only` is
 * the full square icon @capacitor/assets generates launcher icons from; `icon` is its older name.
 * `icon-foreground` is not on the list: an adaptive icon's foreground alone is not the app's face.
 */
export const ICON_CANDIDATES = [
  "icon-only.png",
  "icon.png",
  "icon-only.webp",
  "icon.webp",
  "icon-only.jpg",
  "icon.jpg",
  "icon-only.jpeg",
  "icon.jpeg",
] as const;

export interface LocalIcon {
  /** Relative to the app, forward slashes, for messages. */
  file: string;
  bytes: Uint8Array<ArrayBuffer>;
  sha256: string;
  info: AppIconInfo;
}

export type IconLookup =
  | { found: true; icon: LocalIcon }
  | {
      found: false;
      /** `missing` when there is no artwork to use; `unusable` when there is, and it is wrong. */
      kind: "missing" | "unusable";
      reason: string;
    };

function relative(appDir: string, file: string): string {
  return path.relative(appDir, file).split(path.sep).join("/");
}

/**
 * Finds and checks the flavour's icon. Reads one file at most and writes nothing, so a deploy can
 * ask before it does any work; the check is the server's own rule from @capuchoo/core.
 */
export function findFlavourIcon(input: {
  appDir: string;
  assetPath: string | null;
  declaredAssetPath: string | undefined;
}): IconLookup {
  try {
    return lookUp(input);
  } catch (error) {
    return {
      found: false,
      kind: "unusable",
      reason: `could not read ${input.declaredAssetPath ?? "the asset directory"}: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

function lookUp(input: {
  appDir: string;
  assetPath: string | null;
  declaredAssetPath: string | undefined;
}): IconLookup {
  const where = input.declaredAssetPath ?? "the flavour's asset directory";
  const put = `put icon-only.png (square, ${APP_ICON_LIMITS.minSide}-${APP_ICON_LIMITS.maxSide} px) in ${where}`;
  if (!input.assetPath) return { found: false, kind: "missing", reason: `no artwork - ${put}` };

  const present = new Set(fs.readdirSync(input.assetPath));
  const name = ICON_CANDIDATES.find((candidate) => present.has(candidate));
  if (!name) {
    const svgOnly = present.has("icon-only.svg") || present.has("icon.svg");
    return {
      found: false,
      kind: "missing",
      reason: svgOnly
        ? `the icon is an SVG, which the server refuses - ${put}`
        : `no icon in ${where} - ${put}`,
    };
  }

  return readIconFile(input.appDir, path.join(input.assetPath, name));
}

/** Checks one file as an app icon, by the server's rule, without sending it anywhere. */
export function readIconFile(appDir: string, file: string): IconLookup {
  const shown = relative(appDir, file);
  if (!fs.existsSync(file))
    return { found: false, kind: "missing", reason: `${shown} does not exist` };
  const size = fs.statSync(file).size;
  if (size > APP_ICON_LIMITS.maxBytes) {
    return {
      found: false,
      kind: "unusable",
      reason: `${shown} is ${Math.round(size / 1024)} KiB; app icons are at most ${APP_ICON_LIMITS.maxBytes / 1024} KiB`,
    };
  }

  const bytes = fs.readFileSync(file);
  const inspection = inspectAppIcon(bytes);
  if (!inspection.ok) {
    return { found: false, kind: "unusable", reason: `${shown}: ${inspection.message}` };
  }

  return {
    found: true,
    icon: {
      file: shown,
      bytes,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      info: inspection.icon,
    },
  };
}
