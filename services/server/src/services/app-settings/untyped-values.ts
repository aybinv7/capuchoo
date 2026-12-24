import {
  settingValueProblem,
  type SettingShape,
  type SettingValue,
  type SettingValues,
} from "@capuchoo/core";
import type { Selectable } from "kysely";
import type { AppConfigTable, Channel } from "../../db/schema";
import { conflict } from "../../lib/errors";
import { resolveConfigRows } from "../../repositories/app-config";

/**
 * What the channels get today from the untyped entries of a key that is being given a type, so that
 * typing it moves no channel by itself. Null when the key has none; refused when one does not fit.
 */
export function valuesOfUntyped(
  key: string,
  shape: SettingShape,
  fallback: SettingValue,
  rows: readonly Selectable<AppConfigTable>[],
  channels: readonly Channel[],
): SettingValues | null {
  const own = rows.filter((row) => row.key === key);
  if (own.length === 0) return null;
  const overrides: Record<string, SettingValue> = {};
  for (const channel of channels) {
    const config = resolveConfigRows(own, channel.environment, channel.name);
    if (!(key in config)) continue;
    const value = config[key] as SettingValue;
    const problem = settingValueProblem(shape, value);
    if (problem) {
      throw conflict(
        `${channel.name} gets ${JSON.stringify(value)} today, which does not fit. ${problem}`,
        "value_does_not_fit",
      );
    }
    if (value !== fallback) overrides[channel.name] = value;
  }
  return { default: fallback, channels: overrides };
}
