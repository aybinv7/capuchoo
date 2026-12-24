import {
  SETTING_KEY_PATTERN,
  settingShapeProblem,
  type SettingKind,
  type SettingShape,
} from "@capuchoo/core";
import type { RemoteSetting } from "../../types/remote-settings.types";
import type { ConfigEntry } from "../../types/settings.types";
import { draftOf, type ValueDraft } from "./value-draft";

/** What a setting is, while a person fills it in. The limits are text until they are numbers. */
export interface DefinitionDraft {
  key: string;
  kind: SettingKind;
  description: string;
  minimum: string;
  maximum: string;
  choices: string[];
  value: ValueDraft;
}

export function newDefinition(): DefinitionDraft {
  return {
    key: "",
    kind: "boolean",
    description: "",
    minimum: "",
    maximum: "",
    choices: [],
    value: "false",
  };
}

export function definitionOf(setting: RemoteSetting): DefinitionDraft {
  return {
    key: setting.key,
    kind: setting.kind,
    description: setting.description,
    minimum: draftOf(setting.minimum),
    maximum: draftOf(setting.maximum),
    choices: [...(setting.choices ?? [])],
    value: draftOf(setting.default),
  };
}

export function definitionOfEntry(entry: ConfigEntry, kind: SettingKind): DefinitionDraft {
  return { ...newDefinition(), key: entry.key, kind, value: entry.value };
}

/** The value a kind starts from when a person switches to it. */
export function firstValue(kind: SettingKind, choices: readonly string[]): ValueDraft {
  if (kind === "boolean") return "false";
  return kind === "choice" ? (choices[0] ?? "") : "";
}

/** Not a number when it is no whole number, so the shape rules refuse it in their own words. */
function limit(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  return /^-?\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

export function shapeOf(draft: DefinitionDraft): SettingShape {
  return {
    kind: draft.kind,
    minimum: draft.kind === "integer" ? limit(draft.minimum) : null,
    maximum: draft.kind === "integer" ? limit(draft.maximum) : null,
    choices: draft.kind === "choice" ? draft.choices : null,
  };
}

export function keyProblem(key: string, taken: readonly string[]): string | null {
  if (key === "") return null;
  if (!SETTING_KEY_PATTERN.test(key)) return "Letters, digits, _ . - and no leading digit.";
  return taken.includes(key) ? "There is a setting with this key." : null;
}

export const shapeProblem = (draft: DefinitionDraft) => settingShapeProblem(shapeOf(draft));
