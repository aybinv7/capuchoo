import type { Environment, Platform } from "@capuchoo/core";
import type { Db } from "../db/database";

/** A release that at least one channel of another environment has served, and every channel that did. */
export interface PromotedRelease {
  kind: "ota" | "native";
  platform: Platform;
  /** A bundle is known by its version, a native build by its number. */
  version: string | number;
  /** What it was built as, and what it still says it is. */
  flavour: Environment;
  channelIds: string[];
}

interface ServedRow {
  id: string;
  kind: PromotedRelease["kind"];
  platform: Platform;
  version: string | number;
  flavour: Environment;
  channel_id: string;
  environment: Environment;
}

function servedBundles(db: Db, appId: string) {
  return db
    .selectFrom("channel_events as served")
    .innerJoin("bundles", "bundles.id", "served.to_id")
    .innerJoin("channels", "channels.id", "served.channel_id")
    .select([
      "bundles.id",
      "bundles.platform",
      "bundles.version_name as version",
      "bundles.flavour",
      "served.channel_id",
      "channels.environment",
    ])
    .distinct()
    .where("channels.app_id", "=", appId)
    .where((eb) =>
      eb.exists(
        eb
          .selectFrom("channel_events as moved")
          .innerJoin("channels as target", "target.id", "moved.channel_id")
          .select("moved.id")
          .where("target.app_id", "=", appId)
          .whereRef("moved.to_id", "=", "bundles.id")
          .whereRef("target.environment", "!=", "bundles.flavour"),
      ),
    )
    .execute();
}

function servedNatives(db: Db, appId: string) {
  return db
    .selectFrom("channel_events as served")
    .innerJoin("native_builds", "native_builds.id", "served.to_id")
    .innerJoin("channels", "channels.id", "served.channel_id")
    .select([
      "native_builds.id",
      "native_builds.platform",
      "native_builds.version_code as version",
      "native_builds.flavour",
      "served.channel_id",
      "channels.environment",
    ])
    .distinct()
    .where("channels.app_id", "=", appId)
    .where((eb) =>
      eb.exists(
        eb
          .selectFrom("channel_events as moved")
          .innerJoin("channels as target", "target.id", "moved.channel_id")
          .select("moved.id")
          .where("target.app_id", "=", appId)
          .whereRef("moved.to_id", "=", "native_builds.id")
          .whereRef("target.environment", "!=", "native_builds.flavour"),
      ),
    )
    .execute();
}

function byRelease(rows: readonly ServedRow[]): PromotedRelease[] {
  const releases = new Map<string, PromotedRelease>();
  for (const { id, kind, platform, version, flavour, channel_id } of rows) {
    const known = releases.get(id);
    if (known) known.channelIds.push(channel_id);
    else releases.set(id, { kind, platform, version, flavour, channelIds: [channel_id] });
  }
  return [...releases.values()];
}

/** Every release of the app that was promoted, deleted ones included: phones may still run them. */
export async function listPromotedReleases(db: Db, appId: string): Promise<PromotedRelease[]> {
  const [bundles, natives] = await Promise.all([
    servedBundles(db, appId),
    servedNatives(db, appId),
  ]);
  return byRelease([
    ...bundles.map((row) => ({ ...row, kind: "ota" as const })),
    ...natives.map((row) => ({ ...row, kind: "native" as const })),
  ]);
}
