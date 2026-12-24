import type { SettingValue } from "@capuchoo/core";
import type { SettingChangeEntry } from "../../types/remote-settings.types";
import { valueWords } from "./setting-words";

export interface ChangeWords {
  title: string;
  /** Null when the change is not from one value to another. */
  from: string | null;
  to: string | null;
  note: string | null;
}

const FIELDS: Record<string, string> = {
  description: "description",
  minimum: "least",
  maximum: "most",
  choices: "choices",
};

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function words(value: unknown): string {
  return valueWords(value as SettingValue | null | undefined);
}

function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

/** One line of a setting's history, whatever the audit entry holds. */
export function changeWords(entry: SettingChangeEntry): ChangeWords {
  const details = record(entry.details);
  const note = text(details.reason);
  const channel = text(details.channel);
  switch (entry.action) {
    case "setting.create":
      return { title: "Added", from: null, to: words(details.to), note };
    case "setting.edit": {
      const fields = Object.keys(record(details.to)).map((field) => FIELDS[field] ?? field);
      return { title: `Edited the ${fields.join(" and the ")}`, from: null, to: null, note };
    }
    case "setting.clear":
      return { title: channel ?? "", from: words(details.from), to: "default", note };
    case "setting.value":
      return {
        title: channel ?? "Default",
        from: channel !== null && details.from === null ? "default" : words(details.from),
        to: words(details.to),
        note,
      };
    default:
      return { title: entry.action, from: null, to: null, note };
  }
}
