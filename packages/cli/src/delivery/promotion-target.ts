import { promotionTargets } from "@capuchoo/core";
import type { ChannelRecord } from "../services/wire.js";

/**
 * The channel a promotion goes to: the one named with `--to`, or the only release channel of the
 * next environment. Throws, naming the choices, when there is none or more than one.
 */
export function promotionTarget(
  source: ChannelRecord,
  channels: readonly ChannelRecord[],
  to?: string,
): ChannelRecord {
  if (source.kind === "client")
    throw new Error(
      `"${source.name}" is a client channel: it follows its base channel, and nothing is promoted from it.`,
    );

  if (to !== undefined) {
    const named = channels.find((channel) => channel.name === to);
    if (!named)
      throw new Error(
        `Channel "${to}" does not exist for this app. Available: ${channels.map((channel) => channel.name).join(", ")}.`,
      );
    if (named.id === source.id) throw new Error(`"${to}" is the channel you are promoting from.`);
    if (named.kind === "client")
      throw new Error(
        `"${to}" is a client channel: deliver to it with capuchoo channel point ${to}, once its base channel has served the release.`,
      );
    return named;
  }

  const targets = promotionTargets(source.environment, channels);
  if (targets.length === 0)
    throw new Error(
      `No release channel comes after "${source.name}" (${source.environment}). Name one with --to.`,
    );
  if (targets.length > 1)
    throw new Error(
      `More than one channel comes after "${source.name}": ${targets.map((target) => target.name).join(", ")}. Name one with --to.`,
    );
  return targets[0]!;
}
