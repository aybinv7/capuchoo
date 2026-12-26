/** Where a release goes next: from dev to staging to prod, skipping what an app does not have. */

import type { ChannelKind } from "./channel-pointer.js";
import type { Environment } from "./update-contract.js";

/** The order releases travel in, from the first testers to everybody. */
export const PROMOTION_ORDER: readonly Environment[] = ["dev", "staging", "prod"];

export interface PromotionChannel {
  name: string;
  environment?: Environment | null | undefined;
  /** Absent on servers that predate client channels: a release channel. */
  kind?: ChannelKind | undefined;
}

export interface ChannelPointers {
  current_bundle_id?: string | null | undefined;
  current_native_id?: string | null | undefined;
}

export interface PromotedPointers {
  bundleId: string | null;
  nativeId: string | null;
}

export function promotionRank(environment: Environment | null | undefined): number {
  return environment ? PROMOTION_ORDER.indexOf(environment) : -1;
}

/**
 * The release channels of the nearest environment after `from` that has any. Several when the app
 * keeps more than one channel there: the caller then has to be told which.
 */
export function promotionTargets<T extends PromotionChannel>(
  from: Environment,
  channels: readonly T[],
): T[] {
  for (const environment of PROMOTION_ORDER.slice(promotionRank(from) + 1)) {
    const targets = channels.filter(
      (channel) => channel.environment === environment && (channel.kind ?? "release") === "release",
    );
    if (targets.length > 0) return targets;
  }
  return [];
}

/** The channel furthest along the path; of two in one environment, the first given. */
export function furthestChannel<T extends PromotionChannel>(channels: readonly T[]): T | null {
  return channels.reduce<T | null>(
    (furthest, channel) =>
      !furthest || promotionRank(channel.environment) > promotionRank(furthest.environment)
        ? channel
        : furthest,
    null,
  );
}

/** What moves when `target` takes over what `source` serves: only what it does not serve already. */
export function promotedPointers(
  source: ChannelPointers,
  target: ChannelPointers,
  only: "ota" | "native" | "both" = "both",
): PromotedPointers {
  const moved = (from: string | null | undefined, to: string | null | undefined) =>
    from && from !== to ? from : null;
  return {
    bundleId: only === "native" ? null : moved(source.current_bundle_id, target.current_bundle_id),
    nativeId: only === "ota" ? null : moved(source.current_native_id, target.current_native_id),
  };
}
