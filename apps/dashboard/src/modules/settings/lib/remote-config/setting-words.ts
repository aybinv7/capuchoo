import type { SettingShape, SettingValue } from "@capuchoo/core";

/** What a setting may be: `Whole number, 1 to 50`. */
export function shapeWords(shape: SettingShape): string {
  switch (shape.kind) {
    case "boolean":
      return "On or off";
    case "integer": {
      const { minimum, maximum } = shape;
      if (minimum !== null && maximum !== null) return `Whole number, ${minimum} to ${maximum}`;
      if (minimum !== null) return `Whole number, at least ${minimum}`;
      if (maximum !== null) return `Whole number, at most ${maximum}`;
      return "Whole number";
    }
    case "choice":
      return `One of ${(shape.choices ?? []).join(", ")}`;
    case "text":
      return "Text";
  }
}

/** A value as a person reads it; no value means the app uses the one built into it. */
export function valueWords(value: SettingValue | null | undefined): string {
  if (value === null || value === undefined) return "built in";
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (value === "") return "empty";
  return String(value);
}
