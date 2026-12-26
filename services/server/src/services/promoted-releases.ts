import type { Platform } from "@capuchoo/core";
import type { Channel } from "../db/schema";
import type { Deps } from "../http/context";
import { listPromotedReleases, type PromotedRelease } from "../repositories/promoted-releases";

/** What a phone says it runs. */
export interface RunningRelease {
  platform: Platform;
  /** `builtin`, or nothing, while the phone runs what came inside the native build. */
  versionName: string | null | undefined;
  versionCode: number | null | undefined;
}

/** One list per app rather than one answer per version a phone claims, which anybody can invent. */
export function cachedPromotedReleases(deps: Deps, appId: string): Promise<PromotedRelease[]> {
  return deps.cache.get(`app:${appId}`, "promoted-releases", () =>
    listPromotedReleases(deps.db, appId),
  );
}

/** The promoted releases a phone runs: its bundle, the native build underneath, both or neither. */
export function promotedReleasesOf(
  promoted: readonly PromotedRelease[],
  running: RunningRelease,
): PromotedRelease[] {
  return promoted.filter(
    (release) =>
      release.platform === running.platform &&
      release.version === (release.kind === "ota" ? running.versionName : running.versionCode),
  );
}

/**
 * Whether this channel served the phone something that was built for another environment. Such a
 * build still says it is not a production one, and the channel must not refuse its own release.
 */
export function wasPromotedTo(
  channel: Pick<Channel, "id" | "environment">,
  releases: readonly PromotedRelease[],
): boolean {
  return releases.some(
    (release) => release.flavour !== channel.environment && release.channelIds.includes(channel.id),
  );
}
