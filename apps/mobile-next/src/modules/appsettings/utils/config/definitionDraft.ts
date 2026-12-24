import {
  SETTING_KEY_PATTERN,
  SETTING_LIMITS,
  settingShapeProblem,
  type SettingKind,
  type SettingShape,
  type SettingValue,
} from "@capuchoo/core";
import type { AppSetting } from "@/domains/appSettings/appSettings.mappers";
import { draftOf, valueProblem, type ValueDraft } from "./valueDraft";
import type { Words } from "./words";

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

export function definitionOf(setting: AppSetting): DefinitionDraft {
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

/** The value a kind starts from when a person switches to it. */
export function firstValue(kind: SettingKind, choices: readonly string[]): ValueDraft {
  if (kind === "boolean") return "false";
  return kind === "choice" ? (choices[0] ?? "") : "";
}

/** Not a number when it is no whole number, so the shape rules in core refuse it. */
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

export function keyProblem(key: string, taken: readonly string[]): Words | null {
  if (key === "") return null;
  if (!SETTING_KEY_PATTERN.test(key)) return { key: "config.problem.key" };
  return taken.includes(key) ? { key: "config.problem.taken" } : null;
}

export function shapeProblem(draft: DefinitionDraft): Words | null {
  const shape = shapeOf(draft);
  if (settingShapeProblem(shape) === null) return null;
  if (shape.kind === "integer") {
    const whole = [shape.minimum, shape.maximum].every(
      (value) => value === null || Number.isSafeInteger(value),
    );
    return { key: whole ? "config.problem.crossed" : "config.problem.limit" };
  }
  const choices = shape.choices ?? [];
  if (choices.length < 2) return { key: "config.problem.fewChoices" };
  if (choices.length > SETTING_LIMITS.choices)
    return { key: "config.problem.manyChoices", params: { limit: SETTING_LIMITS.choices } };
  if (choices.some((choice) => choice.length > SETTING_LIMITS.choice))
    return { key: "config.problem.longChoice", params: { limit: SETTING_LIMITS.choice } };
  return { key: "config.problem.badChoice" };
}

export interface Misfit {
  /** Null is the default. */
  channel: string | null;
  value: SettingValue;
}

/** The first value already saved that a new definition would not allow; the server refuses those. */
export function firstMisfit(setting: AppSetting, shape: SettingShape): Misfit | null {
  const saved: Misfit[] = [
    { channel: null, value: setting.default },
    ...Object.entries(setting.channels).map(([channel, value]) => ({ channel, value })),
  ];
  return saved.find(({ value }) => valueProblem(shape, value) !== null) ?? null;
}

const EDITABLE = ["description", "minimum", "maximum", "choices"] as const;
type Editable = (typeof EDITABLE)[number];

const alike = (a: DefinitionDraft, b: DefinitionDraft, field: Editable): boolean =>
  JSON.stringify(a[field]) === JSON.stringify(b[field]);

/** Which parts of a definition the draft changes. */
export function editedFields(draft: DefinitionDraft, base: DefinitionDraft): Editable[] {
  return EDITABLE.filter((field) => !alike(draft, base, field));
}

/**
 * The draft over a definition that changed on the server meanwhile: what the person edited stays,
 * the rest follows the server, so saving never undoes somebody else's edit unseen.
 */
export function rebased(
  draft: DefinitionDraft,
  base: DefinitionDraft,
  next: DefinitionDraft,
): DefinitionDraft {
  const mine = editedFields(draft, base);
  return { ...next, ...Object.fromEntries(mine.map((field) => [field, draft[field]])) };
}
