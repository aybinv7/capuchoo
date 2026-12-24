import type { SettingKind } from "@capuchoo/core";
import type { ConfigEntry } from "../../types/settings.types";

/** The kind an untyped entry would have, or null when no kind can hold it. */
export function kindOfEntry(entry: ConfigEntry): SettingKind | null {
  if (entry.value_type === "json") return null;
  if (entry.value_type === "boolean") return "boolean";
  if (entry.value_type === "number")
    return Number.isSafeInteger(Number(entry.value)) ? "integer" : null;
  return "text";
}
