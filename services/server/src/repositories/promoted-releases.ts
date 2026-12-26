import type { Platform } from "@capuchoo/core";
import type { Db } from "../db/database";
import type { Channel } from "../db/schema";

/** What a phone says it runs: a bundle by version, or the web files inside a native build. */
export interface RunningRelease {
  platform: Platform;
  /** `builtin` while the phone runs what came inside the native build. */
  versionName: string;
  versionCode: number;
}

/**
 * Whether what a phone runs was built for another flavour and then served by this channel. Such a
 * build still describes itself as the one it was built as.
 */
export async function wasPromotedTo(
  db: Db,
  channel: Pick<Channel, "id" | "environment">,
  running: RunningRelease,
): Promise<boolean> {
  if (running.versionName !== "builtin") {
    const bundle = await db
      .selectFrom("channel_events")
      .innerJoin("bundles", "bundles.id", "channel_events.to_id")
      .select("channel_events.id")
      .where("channel_events.channel_id", "=", channel.id)
      .where("bundles.platform", "=", running.platform)
      .where("bundles.version_name", "=", running.versionName)
      .where("bundles.flavour", "!=", channel.environment)
      .limit(1)
      .executeTakeFirst();
    return Boolean(bundle);
  }
  const platform = running.platform;
  if (running.versionCode <= 0 || platform === "web") return false;
  const native = await db
    .selectFrom("channel_events")
    .innerJoin("native_builds", "native_builds.id", "channel_events.to_id")
    .select("channel_events.id")
    .where("channel_events.channel_id", "=", channel.id)
    .where("native_builds.platform", "=", platform)
    .where("native_builds.version_code", "=", running.versionCode)
    .where("native_builds.flavour", "!=", channel.environment)
    .limit(1)
    .executeTakeFirst();
  return Boolean(native);
}
