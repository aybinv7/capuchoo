import type { SettingShape } from "@capuchoo/core";
import type { ValueDraft } from "./valueDraft";

/** The widest range a slider can still land on one number of, on a phone. */
const SLIDER_STEPS = 60;

type Limits = Pick<SettingShape, "minimum" | "maximum">;

function clamped({ minimum, maximum }: Limits, value: number): number {
  const low = minimum ?? Number.MIN_SAFE_INTEGER;
  const high = maximum ?? Number.MAX_SAFE_INTEGER;
  return Math.min(high, Math.max(low, value));
}

function numberOf(draft: ValueDraft): number | null {
  return /^-?\d+$/.test(draft.trim()) ? Number(draft) : null;
}

/** One step from what is typed, kept within the limits; null when there is nowhere to go. */
export function stepped(limits: Limits, draft: ValueDraft, by: 1 | -1): ValueDraft | null {
  const current = numberOf(draft);
  if (current === null) return String(clamped(limits, 0));
  const next = clamped(limits, current + by);
  return next === current ? null : String(next);
}

/** The slider's range and place, or null when a slider would not help. */
export function sliderOf(
  limits: Limits,
  draft: ValueDraft,
): { min: number; max: number; value: number } | null {
  const { minimum, maximum } = limits;
  if (minimum === null || maximum === null) return null;
  const span = maximum - minimum;
  if (!(span >= 2 && span <= SLIDER_STEPS)) return null;
  return {
    min: minimum,
    max: maximum,
    value: clamped(limits, numberOf(draft) ?? minimum),
  };
}

/** Android's numeric keyboard has no minus, so a number that may be negative gets the full one. */
export function keyboardFor(minimum: number | null): "numeric" | "text" {
  return minimum !== null && minimum >= 0 ? "numeric" : "text";
}
