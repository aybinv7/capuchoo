import {
  SETTING_LIMITS,
  settingValueProblem,
  type SettingShape,
  type SettingValue,
} from "@capuchoo/core";
import type { Words } from "./words";

/** A value being typed or picked, always as text; the control decides how it looks. */
export type ValueDraft = string;

export interface ReadDraft {
  value: SettingValue | null;
  problem: Words | null;
}

export function draftOf(value: SettingValue | null): ValueDraft {
  return value === null ? "" : String(value);
}

function read(shape: SettingShape, draft: ValueDraft): SettingValue | null {
  if (shape.kind === "boolean") return draft === "true" || (draft === "false" ? false : null);
  if (shape.kind === "integer") return /^-?\d+$/.test(draft.trim()) ? Number(draft) : null;
  return draft;
}

/** `@capuchoo/core` decides whether a value fits; this only says why not in the reader's words. */
export function valueProblem(shape: SettingShape, value: SettingValue | null): Words | null {
  if (settingValueProblem(shape, value) === null) return null;
  if (shape.kind === "boolean") return { key: "config.problem.switch" };
  if (shape.kind === "choice") return { key: "config.problem.choice" };
  if (shape.kind === "text")
    return { key: "config.problem.long", params: { limit: SETTING_LIMITS.text } };
  if (typeof value === "number" && shape.minimum !== null && value < shape.minimum)
    return { key: "config.problem.least", params: { limit: shape.minimum } };
  if (typeof value === "number" && shape.maximum !== null && value > shape.maximum)
    return { key: "config.problem.most", params: { limit: shape.maximum } };
  return { key: "config.problem.number" };
}

/** The value a draft stands for, or why it is not one yet. */
export function readDraft(shape: SettingShape, draft: ValueDraft): ReadDraft {
  const value = read(shape, draft);
  const problem = valueProblem(shape, value);
  return { value: problem ? null : value, problem };
}
