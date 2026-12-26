import {
  bumpVersion,
  compareVersions,
  formatVersion,
  nextBuildNumber,
  parseVersion,
  type BumpType,
  type Environment,
  type Platform,
} from "@capuchoo/core";
import type { AppArtefacts } from "../services/wire.js";

/** What `-v` accepts: a semantic bump, `auto`, or an exact version such as a tag's. */
export type VersionRequest = BumpType | "auto" | (string & {});

const BUMPS: readonly string[] = ["major", "minor", "patch"];
const KEYWORDS: readonly string[] = [...BUMPS, "auto"];

const isBump = (request: string): request is BumpType => BUMPS.includes(request);

/** Null when `-v` is usable, else why not. A leading `v`, as in a git tag, is accepted. */
export function describeVersionRequestProblem(request: string): string | null {
  if (KEYWORDS.includes(request) || parseVersion(request.replace(/^v/, ""))) return null;
  return `-v takes major, minor, patch, auto or a version such as 1.2.3; "${request}" is none of them`;
}

/**
 * A prerelease of the next patch, numbered after the highest one already published:
 * `0.1.10` on dev becomes `0.1.11-dev.1`, then `0.1.11-dev.2`. It sorts above what devices run
 * and below the `0.1.11` a prod release will take, so a CI build never claims a real version.
 */
export function nextPrerelease(
  current: string,
  environment: Environment,
  published: readonly string[],
): string {
  const prefix = `${bumpVersion(current, "patch")}-${environment}.`;
  const highest = published
    .filter((version) => version.startsWith(prefix))
    .map((version) => Number(version.slice(prefix.length)))
    .filter((number) => Number.isInteger(number) && number > 0)
    .reduce((max, number) => Math.max(max, number), 0);
  return `${prefix}${highest + 1}`;
}

/** `1.5.0-dev.3` becomes `1.5.0`. */
function releaseOf(version: string): string {
  const parsed = parseVersion(version);
  return parsed
    ? formatVersion({ major: parsed.major, minor: parsed.minor, patch: parsed.patch })
    : version;
}

/**
 * The next version of an app that builds once for every channel. The file tested on `dev` is the one
 * prod gets, name included, so it is named as a release from the start: package.json's version
 * while nothing published reaches it, else the patch after the highest one published.
 */
export function nextSharedVersion(current: string, published: readonly string[]): string {
  const wanted = releaseOf(current);
  const highest = published
    .filter((version) => parseVersion(version) !== null)
    .reduce<string | null>(
      (max, version) => (max === null || compareVersions(version, max) > 0 ? version : max),
      null,
    );
  if (highest === null || compareVersions(wanted, highest) > 0) return wanted;
  return parseVersion(highest)?.prerelease ? releaseOf(highest) : bumpVersion(highest, "patch");
}

export interface VersionResolution {
  version: string;
  /** Shown beside the version, e.g. "patch from 0.1.10". */
  origin: string | null;
}

/**
 * `auto` publishes prod exactly as package.json says - a prod version is a decision, made in a
 * commit - and gives dev and staging a prerelease that needs no commit at all. An app that builds
 * once for every channel has one line of plain versions instead, whichever channel it publishes to.
 */
export function resolveReleaseVersion(input: {
  current: string;
  request: VersionRequest | undefined;
  environment: Environment;
  published: readonly string[];
  /** The app builds once for every channel. */
  sharedBuilds?: boolean;
}): VersionResolution {
  const { current, request, environment } = input;
  if (!request) return { version: current, origin: null };
  if (isBump(request))
    return { version: bumpVersion(current, request), origin: `${request} from ${current}` };
  if (request !== "auto") return { version: request.replace(/^v/, ""), origin: "given" };
  if (input.sharedBuilds) {
    const version = nextSharedVersion(current, input.published);
    return {
      version,
      origin: version === current ? "package.json" : "next version, for every channel",
    };
  }
  if (environment === "prod") return { version: current, origin: "package.json" };
  return {
    version: nextPrerelease(current, environment, input.published),
    origin: `next ${environment} build after ${current}`,
  };
}

/** The `auto` answer to "Bump the version?", where it means something other than "No bump". */
export function autoVersionChoice(environment: Environment, sharedBuilds: boolean) {
  if (sharedBuilds) return [{ value: "auto", label: "auto", hint: "next free version" }];
  if (environment === "prod") return [];
  return [{ value: "auto", label: "auto", hint: `next ${environment} prerelease` }];
}

/** Bundle versions the server already holds for this platform; they are unique per app. */
export function publishedBundleVersions(
  artefacts: AppArtefacts | null,
  platform: Platform,
): string[] {
  return (artefacts?.bundles ?? [])
    .filter((bundle) => bundle.platform === platform)
    .map((bundle) => bundle.version_name);
}

/**
 * Every version a device of this platform could already be running: published bundles, and the
 * web build inside each published APK, which carries the APK's version. An OTA numbered only after
 * the bundles could equal an APK's built-in version, and a device running that APK would never
 * see it as an update.
 */
export function publishedWebVersions(artefacts: AppArtefacts | null, platform: Platform): string[] {
  const natives = (artefacts?.native_builds ?? [])
    .filter((build) => build.platform === platform)
    .map((build) => build.version_name);
  return [...new Set([...publishedBundleVersions(artefacts, platform), ...natives])];
}

/**
 * The build number after the highest the server holds for this flavour, or 1. An app that shares its
 * builds counts all flavours together, from `sharedFrom` up.
 */
export function nextPublishedCode(
  artefacts: AppArtefacts | null,
  platform: Platform,
  environment: Environment,
  sharedFrom?: number | null,
): number {
  return nextBuildNumber(artefacts?.native_builds ?? [], {
    platform,
    flavour: environment,
    sharedFrom,
  });
}

/** Refused before building: the upload would end in a conflict after the whole build. */
export function describeTakenVersion(input: {
  kind: "ota" | "native";
  version: string;
  platform: Platform;
  environment: Environment;
  artefacts: AppArtefacts | null;
}): string | null {
  if (input.kind !== "ota") return null;
  if (!publishedBundleVersions(input.artefacts, input.platform).includes(input.version))
    return null;
  const hint =
    input.environment === "prod"
      ? "Raise the version in package.json, or pass -v patch"
      : "Pass -v auto to publish the next free version, or raise the version in package.json";
  return `Version ${input.version} is already published for ${input.platform}. ${hint}.`;
}
