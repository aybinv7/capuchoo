import { furthestChannel } from "@capuchoo/core";
import type { Channel, Device } from "../db/schema";
import type { PromotedRelease } from "../repositories/promoted-releases";

export type ChannelSource = "assigned" | "self" | "promoted" | "reported" | "none";

export type ChannelChoices = Pick<
  Device,
  "assigned_channel_id" | "self_channel_id" | "followed_channel_id"
>;

/**
 * Which channel serves a device: a dashboard assignment wins, then a choice the device made for
 * itself (only on a channel that allows it), then the channels that served the promoted build it
 * runs, then the channel its build reports.
 */
export function resolveDeviceChannel(input: {
  channels: readonly Channel[];
  device: ChannelChoices | undefined;
  reported: string | undefined;
  /** The promoted releases the device runs; none for an app that builds once per channel. */
  promoted: readonly PromotedRelease[];
}): { channel: Channel | null; source: ChannelSource } {
  const byId = (id: string | null) =>
    id ? input.channels.find((channel) => channel.id === id) : undefined;

  const assigned = byId(input.device?.assigned_channel_id ?? null);
  if (assigned) return { channel: assigned, source: "assigned" };

  const self = byId(input.device?.self_channel_id ?? null);
  if (self?.allow_device_self_set) return { channel: self, source: "self" };

  const reported = input.reported
    ? input.channels.find((channel) => channel.name === input.reported)
    : undefined;

  const promoted = promotedChannel(input.channels, input.promoted, {
    followed: byId(input.device?.followed_channel_id ?? null),
    reported,
  });
  if (promoted) return { channel: promoted, source: "promoted" };

  if (reported) return { channel: reported, source: "reported" };
  return { channel: null, source: "none" };
}

/**
 * A promoted build reports the channel it was compiled for, not the one that delivered it. The
 * device stays on the channel it followed when that one served the build; a device never seen
 * before joins the furthest channel that did, so nobody is given test builds by accident.
 */
function promotedChannel(
  channels: readonly Channel[],
  promoted: readonly PromotedRelease[],
  device: { followed: Channel | undefined; reported: Channel | undefined },
): Channel | null {
  const { followed, reported } = device;
  const compiled = promoted.filter(
    (release) => !reported || release.flavour === reported.environment,
  );
  if (compiled.length === 0) return null;
  const served = new Set(compiled.flatMap((release) => release.channelIds));
  if (followed && served.has(followed.id)) return followed;
  return furthestChannel(
    channels.filter((channel) => channel.kind === "release" && served.has(channel.id)),
  );
}
