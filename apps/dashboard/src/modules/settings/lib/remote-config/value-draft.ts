import { settingValueProblem, type SettingShape, type SettingValue } from "@capuchoo/core";

/** A value being typed or picked, always as text; the field decides how it looks. */
export type ValueDraft = string;

export interface ReadDraft {
  value: SettingValue | null;
  problem: string | null;
}

export function draftOf(value: SettingValue | null): ValueDraft {
  return value === null ? "" : String(value);
}

function read(shape: SettingShape, draft: ValueDraft): unknown {
  if (shape.kind === "boolean") return draft === "true" || (draft === "false" ? false : null);
  if (shape.kind === "integer") return /^-?\d+$/.test(draft.trim()) ? Number(draft) : null;
  return draft;
}

/** The value a draft stands for, or why it is not one yet. */
export function readDraft(shape: SettingShape, draft: ValueDraft): ReadDraft {
  const value = read(shape, draft);
  const problem = settingValueProblem(shape, value);
  return problem === null
    ? { value: value as SettingValue, problem: null }
    : { value: null, problem };
}
