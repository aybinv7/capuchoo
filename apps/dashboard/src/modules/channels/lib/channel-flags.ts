import type { ChannelFlag } from "../types/channels.types";

export interface FlagDescriptor {
  key: ChannelFlag;
  label: string;
  description: string;
  /** What turning it on or off does to phones, for the confirmation. */
  effect: { on: string; off: string };
}

/** The channel settings that change what a device is served, in the order they are read. */
export const DELIVERY_FLAGS: readonly FlagDescriptor[] = [
  {
    key: "android_enabled",
    label: "Android",
    description: "Serve Android devices.",
    effect: {
      on: "Android phones get what the channel serves again.",
      off: "Android phones get no update at all until this is on again. They keep what they run.",
    },
  },
  {
    key: "ios_enabled",
    label: "iOS",
    description: "Serve iOS devices.",
    effect: {
      on: "iPhones get what the channel serves again.",
      off: "iPhones get no update at all until this is on again. They keep what they run.",
    },
  },
  {
    key: "allow_dev",
    label: "Development builds",
    description: "Serve devices running a debug build of the app.",
    effect: {
      on: "Phones that run a debug build of the app start to get what the channel serves.",
      off: "Phones that run a debug build of the app stop getting updates.",
    },
  },
  {
    key: "allow_emulator",
    label: "Emulators",
    description: "Serve emulators and simulators.",
    effect: {
      on: "Emulators and simulators start to get what the channel serves.",
      off: "Emulators and simulators stop getting updates.",
    },
  },
  {
    key: "allow_device_self_set",
    label: "Device self-selection",
    description: "A device may move itself onto this channel.",
    effect: {
      on: "Any phone may move itself onto the channel from inside the app.",
      off: "Phones can no longer move themselves onto the channel, and those that did go back to their own.",
    },
  },
  {
    key: "public",
    label: "Public",
    description: "Name this channel in the list a phone can ask for. It moves no phone.",
    effect: {
      on: "The app on a phone sees this channel in its list. No phone moves.",
      off: "The app on a phone no longer sees this channel in its list. No phone moves.",
    },
  },
];

/** A switch on a production channel is asked about first; elsewhere it saves at once. */
export const asksFirst = (channel: { environment: string }): boolean =>
  channel.environment === "prod";

const POINTER_ACTIONS = new Set([
  "point_bundle",
  "point_native",
  "rollback_bundle",
  "rollback_native",
]);

/** Mirrors the server's lock: an environment is fixed once the channel has pointed at anything. */
export function hasServed(history: readonly { action: string }[]): boolean {
  return history.some((entry) => POINTER_ACTIONS.has(entry.action));
}
