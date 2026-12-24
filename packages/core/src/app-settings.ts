import type { Environment } from "./update-contract.js";

export const SETTING_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_.-]{0,127}$/;

export const SETTING_KINDS = ["boolean", "integer", "choice", "text"] as const;
export type SettingKind = (typeof SETTING_KINDS)[number];
export type SettingValue = boolean | number | string;

export const SETTING_LIMITS = {
  description: 500,
  choices: 20,
  choice: 64,
  text: 2_000,
  integer: Number.MAX_SAFE_INTEGER,
} as const;

/** What a setting's value may be. The limits apply to `integer`, the choices to `choice`. */
export interface SettingShape {
  kind: SettingKind;
  minimum: number | null;
  maximum: number | null;
  choices: readonly string[] | null;
}

/** What each channel is served: its own value where it has one, the app's default otherwise. */
export interface SettingValues {
  default: SettingValue;
  channels: Readonly<Record<string, SettingValue>>;
}

export interface SettingChannel {
  name: string;
  environment: Environment;
}

/** One channel whose served value a change moves. Null is no value: the app uses its own. */
export interface SettingEffect {
  channel: string;
  environment: Environment;
  from: SettingValue | null;
  to: SettingValue | null;
}

export function isSettingKind(value: unknown): value is SettingKind {
  return typeof value === "string" && (SETTING_KINDS as readonly string[]).includes(value);
}

function limitsProblem(shape: SettingShape): string | null {
  for (const limit of [shape.minimum, shape.maximum])
    if (limit !== null && !Number.isSafeInteger(limit)) return "A limit is a whole number.";
  if (shape.minimum !== null && shape.maximum !== null && shape.minimum > shape.maximum)
    return "The least cannot be more than the most.";
  return null;
}

function choicesProblem(choices: readonly string[] | null): string | null {
  if (!choices || choices.length < 2) return "Give at least two choices.";
  if (choices.length > SETTING_LIMITS.choices) return `At most ${SETTING_LIMITS.choices} choices.`;
  if (choices.some((choice) => choice.trim() === "" || choice !== choice.trim()))
    return "A choice cannot be empty, or start or end with a space.";
  if (choices.some((choice) => choice.length > SETTING_LIMITS.choice))
    return `A choice has at most ${SETTING_LIMITS.choice} characters.`;
  if (new Set(choices).size !== choices.length) return "Two choices are the same.";
  return null;
}

/** Why a setting cannot be defined like this, in a sentence for a person, or null. */
export function settingShapeProblem(shape: SettingShape): string | null {
  if (shape.kind !== "integer" && (shape.minimum !== null || shape.maximum !== null))
    return "Only a whole number has a least and a most.";
  if (shape.kind !== "choice" && shape.choices !== null)
    return "Only a setting that is one of a list has choices.";
  if (shape.kind === "integer") return limitsProblem(shape);
  if (shape.kind === "choice") return choicesProblem(shape.choices);
  return null;
}

/** Why a value does not fit its setting, in a sentence for a person, or null. */
export function settingValueProblem(shape: SettingShape, value: unknown): string | null {
  switch (shape.kind) {
    case "boolean":
      return typeof value === "boolean" ? null : "It is on or off: true or false.";
    case "integer":
      if (typeof value !== "number" || !Number.isSafeInteger(value)) return "It is a whole number.";
      if (shape.minimum !== null && value < shape.minimum) return `The least is ${shape.minimum}.`;
      if (shape.maximum !== null && value > shape.maximum) return `The most is ${shape.maximum}.`;
      return null;
    case "choice":
      return typeof value === "string" && (shape.choices ?? []).includes(value)
        ? null
        : `It is one of: ${(shape.choices ?? []).join(", ")}.`;
    case "text":
      if (typeof value !== "string") return "It is a text.";
      return value.length <= SETTING_LIMITS.text
        ? null
        : `A text has at most ${SETTING_LIMITS.text} characters.`;
  }
}

/** The value a channel is served; a channel nobody knows, or none, has the default. */
export function servedSetting(values: SettingValues, channel: string | null): SettingValue {
  return channel !== null && Object.prototype.hasOwnProperty.call(values.channels, channel)
    ? values.channels[channel]!
    : values.default;
}

/** Every channel whose served value differs between two states of a setting; null is no setting. */
export function settingEffects(
  channels: readonly SettingChannel[],
  before: SettingValues | null,
  after: SettingValues | null,
): SettingEffect[] {
  return channels
    .map((channel) => ({
      channel: channel.name,
      environment: channel.environment,
      from: before && servedSetting(before, channel.name),
      to: after && servedSetting(after, channel.name),
    }))
    .filter((effect) => effect.from !== effect.to);
}

/**
 * What a person types before a change reaches production: the channel's name when it is one, the
 * word `production` when there are several, null when production keeps what it has.
 */
export function productionPhrase(effects: readonly SettingEffect[]): string | null {
  const production = effects.filter((effect) => effect.environment === "prod");
  if (production.length === 0) return null;
  return production.length === 1 ? production[0]!.channel : "production";
}
