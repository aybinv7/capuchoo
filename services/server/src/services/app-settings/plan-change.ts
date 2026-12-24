import {
  SETTING_KEY_PATTERN,
  SETTING_LIMITS,
  productionPhrase,
  settingEffects,
  settingShapeProblem,
  settingValueProblem,
  type SettingShape,
  type SettingValue,
  type SettingValues,
} from "@capuchoo/core";
import type { Db } from "../../db/database";
import type { Channel } from "../../db/schema";
import { badRequest, conflict, notFound } from "../../lib/errors";
import { listAppConfig } from "../../repositories/app-config";
import {
  findAppSetting,
  type AppSetting,
  type SettingWrite,
} from "../../repositories/app-settings";
import { listChannels } from "../../repositories/channels";
import type { SettingChange, SettingPatch, SettingPlan } from "./change.types";
import { valuesOfUntyped } from "./untyped-values";

function checkShape(shape: SettingShape): void {
  const problem = settingShapeProblem(shape);
  if (problem) throw badRequest(problem, "invalid_setting");
}

function checkValue(shape: SettingShape, value: SettingValue): void {
  const problem = settingValueProblem(shape, value);
  if (problem) throw badRequest(problem, "invalid_value");
}

function checkDescription(description: string): void {
  if (description.length > SETTING_LIMITS.description)
    throw badRequest(`A description has at most ${SETTING_LIMITS.description} characters.`);
}

function changed(setting: AppSetting, patch: SettingPatch): SettingPatch {
  return Object.fromEntries(
    Object.entries(patch).filter(
      ([field, value]) =>
        value !== undefined &&
        JSON.stringify(value) !== JSON.stringify(setting[field as keyof SettingPatch]),
    ),
  );
}

function checkEverySavedValue(next: SettingWrite): void {
  const saved: [string, SettingValue][] = [
    ["The default", next.values.default],
    ...Object.entries(next.values.channels),
  ];
  for (const [who, value] of saved) {
    const problem = settingValueProblem(next, value);
    if (problem)
      throw conflict(
        `${who} is ${String(value)}. ${problem} Change it first.`,
        "value_does_not_fit",
      );
  }
}

function withValue(
  setting: AppSetting,
  channels: readonly Channel[],
  channel: string | null,
  value: SettingValue | null,
): SettingValues {
  if (channel === null) {
    if (value === null) throw badRequest("The default always has a value.", "invalid_value");
    checkValue(setting, value);
    return { ...setting.values, default: value };
  }
  if (!channels.some((known) => known.name === channel)) throw notFound(`Channel "${channel}"`);
  if (value === null) {
    const { [channel]: _gone, ...others } = setting.values.channels;
    return { ...setting.values, channels: others };
  }
  checkValue(setting, value);
  return { ...setting.values, channels: { ...setting.values.channels, [channel]: value } };
}

/** Works out what a change would do and refuses one that cannot be made. Writes nothing. */
export async function planSettingChange(
  db: Db,
  appId: string,
  change: SettingChange,
): Promise<SettingPlan> {
  const [channels, setting] = await Promise.all([
    listChannels(db, appId),
    findAppSetting(db, appId, change.key),
  ]);
  const plan = (
    before: SettingValues | null,
    next: SettingWrite | null,
    changes: boolean,
    audit: SettingPlan["audit"],
  ): SettingPlan => {
    const effects = settingEffects(channels, before, next && next.values);
    return {
      change,
      revision: setting?.revision ?? null,
      settingId: setting?.id ?? null,
      next,
      effects,
      phrase: productionPhrase(effects),
      changes,
      audit,
    };
  };

  if (change.type === "create") {
    if (setting) throw conflict(`"${change.key}" already exists`, "setting_exists");
    if (!SETTING_KEY_PATTERN.test(change.key))
      throw badRequest("A key uses letters, digits, _ . - and does not start with a digit.");
    const { type: _type, value, ...definition } = change;
    checkShape(definition);
    checkValue(definition, value);
    checkDescription(definition.description);
    const untyped = valuesOfUntyped(
      change.key,
      definition,
      value,
      await listAppConfig(db, appId),
      channels,
    );
    return plan(
      untyped,
      { ...definition, values: untyped ?? { default: value, channels: {} } },
      true,
      {
        action: "setting.create",
        details: { setting: change.key, kind: change.kind, to: value },
      },
    );
  }

  if (!setting) throw notFound("Setting");

  if (change.type === "delete") {
    return plan(setting.values, null, true, {
      action: "setting.delete",
      details: { setting: setting.key, from: setting.values.default },
    });
  }

  if (change.type === "edit") {
    const patch = changed(setting, change.patch);
    const next = { ...setting, ...patch };
    checkShape(next);
    checkDescription(next.description);
    checkEverySavedValue(next);
    const from = Object.fromEntries(
      Object.keys(patch).map((field) => [field, setting[field as keyof SettingPatch]]),
    );
    return plan(setting.values, next, Object.keys(patch).length > 0, {
      action: "setting.edit",
      details: { setting: setting.key, from, to: patch },
    });
  }

  const { channel, value } = change;
  const values = withValue(setting, channels, channel, value);
  const held = (from: SettingValues) =>
    channel === null ? from.default : (from.channels[channel] ?? null);
  return plan(setting.values, { ...setting, values }, held(setting.values) !== held(values), {
    action: value === null ? "setting.clear" : "setting.value",
    details: {
      setting: setting.key,
      ...(channel === null ? { on: "default" } : { channel }),
      from: held(setting.values),
      to: value,
    },
  });
}
