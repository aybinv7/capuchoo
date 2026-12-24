import type { SettingShape } from "@capuchoo/core";
import type { Words } from "./words";

/** What a setting may be: a whole number between two limits, one of a list. */
export function shapeWords(shape: SettingShape): Words {
  const { kind, minimum, maximum } = shape;
  if (kind === "choice")
    return { key: "config.shape.choice", params: { choices: (shape.choices ?? []).join(", ") } };
  if (kind !== "integer") return { key: `config.shape.${kind}` };
  if (minimum !== null && maximum !== null)
    return { key: "config.shape.between", params: { minimum, maximum } };
  if (minimum !== null) return { key: "config.shape.least", params: { minimum } };
  if (maximum !== null) return { key: "config.shape.most", params: { maximum } };
  return { key: "config.shape.integer" };
}
