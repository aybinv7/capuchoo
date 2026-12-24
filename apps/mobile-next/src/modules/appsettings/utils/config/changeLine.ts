import type { SettingValue } from "@capuchoo/core";
import type { SettingChange } from "@/domains/appSettings/appSettings.mappers";

/** One side of a change: a value, or following the default. */
export type ChangeEnd = { follows: true } | { follows: false; value: SettingValue | null };

/** One line of a setting's history, whatever the audit entry holds. */
export interface ChangeLine {
  what: "created" | "edited" | "value" | "other";
  /** Null is the default. */
  channel: string | null;
  /** What an edit touched, by locale key. */
  fields: string[];
  from: ChangeEnd | null;
  to: ChangeEnd | null;
  note: string | null;
}

const FIELDS = new Set(["description", "minimum", "maximum", "choices"]);

const isValue = (value: unknown): value is SettingValue =>
  typeof value === "boolean" || typeof value === "number" || typeof value === "string";

const end = (value: unknown): ChangeEnd => ({
  follows: false,
  value: isValue(value) ? value : null,
});

const text = (value: unknown): string | null =>
  typeof value === "string" && value !== "" ? value : null;

export function changeLine({ action, details }: SettingChange): ChangeLine {
  const channel = text(details.channel);
  const line = { channel, fields: [], from: null, to: null, note: text(details.reason) };
  switch (action) {
    case "setting.create":
      return { ...line, what: "created", to: end(details.to) };
    case "setting.edit": {
      const to = details.to && typeof details.to === "object" ? Object.keys(details.to) : [];
      return { ...line, what: "edited", fields: to.filter((field) => FIELDS.has(field)) };
    }
    case "setting.clear":
      return { ...line, what: "value", from: end(details.from), to: { follows: true } };
    case "setting.value":
      return {
        ...line,
        what: "value",
        from:
          channel !== null && (details.from ?? null) === null
            ? { follows: true }
            : end(details.from),
        to: end(details.to),
      };
    default:
      return { ...line, what: "other" };
  }
}
