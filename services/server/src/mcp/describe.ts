import type { Channel } from "../db/schema";

/** A channel's place, its state and its switches, named as `update_channel` takes them. */
export const describeChannel = (channel: Channel) => ({
  id: channel.id,
  name: channel.name,
  environment: channel.environment,
  kind: channel.kind,
  paused: channel.paused,
  allow_downgrade: channel.allow_downgrade,
  switches: {
    public: channel.is_public,
    android_enabled: channel.android_enabled,
    ios_enabled: channel.ios_enabled,
    allow_dev: channel.allow_dev,
    allow_emulator: channel.allow_emulator,
    allow_device_self_set: channel.allow_device_self_set,
  },
});
