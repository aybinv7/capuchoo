import {
  productionPhrase,
  settingEffects,
  type SettingChannel,
  type SettingEffect,
  type SettingValue,
  type SettingValues,
} from "@capuchoo/core";

export interface ValueChange {
  /** Null changes the default. */
  channel: string | null;
  /** Null takes the channel's own value away. */
  value: SettingValue | null;
}

export interface ChangePreview {
  effects: SettingEffect[];
  /** What a person types first, when production is served something else afterwards. */
  phrase: string | null;
  /** Channels a new default does not reach, because they have a value of their own. */
  kept: string[];
  /** It already is like this: there is nothing to save. */
  same: boolean;
}

export const ownValue = (values: SettingValues, channel: string): SettingValue | null =>
  Object.hasOwn(values.channels, channel) ? (values.channels[channel] ?? null) : null;

export function valuesAfter(before: SettingValues, change: ValueChange): SettingValues {
  const { channel, value } = change;
  if (channel === null) return value === null ? before : { ...before, default: value };
  const { [channel]: _own, ...others } = before.channels;
  return {
    default: before.default,
    channels: value === null ? others : { ...others, [channel]: value },
  };
}

/** What a change would do on every channel, by the rules the server applies when it is saved. */
export function previewChange(
  channels: readonly SettingChannel[],
  before: SettingValues,
  change: ValueChange,
): ChangePreview {
  const effects = settingEffects(channels, before, valuesAfter(before, change));
  const held = change.channel === null ? before.default : ownValue(before, change.channel);
  return {
    effects,
    phrase: productionPhrase(effects),
    kept:
      change.channel === null
        ? channels.map((channel) => channel.name).filter((name) => ownValue(before, name) !== null)
        : [],
    same: held === change.value,
  };
}

/** Whether changing this target can reach production: a default does through every channel on it. */
export function reachesProduction(
  channels: readonly SettingChannel[],
  values: SettingValues,
  target: string | null,
): boolean {
  return channels.some(
    (channel) =>
      channel.environment === "prod" &&
      (target === null ? ownValue(values, channel.name) === null : channel.name === target),
  );
}
