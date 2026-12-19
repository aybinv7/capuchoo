import type { ActivityKind } from "../composables/useSessionActivity";

export type MarkTone = "error" | "warning";

export interface TimelineMark {
  /** Where on the track, from 0 to 1. */
  ratio: number;
  tone: MarkTone;
}

const TONE: Partial<Record<ActivityKind, MarkTone>> = {
  error: "error",
  request: "error",
  warning: "warning",
};

/**
 * Where the session went wrong, as marks along its timeline. Marks closer than one bucket merge,
 * keeping the worst of them, so a burst of a hundred errors is one mark and the track stays
 * readable - and cheap to draw - however noisy the session.
 */
export function timelineMarks(
  items: ReadonlyArray<{ at: number; kind: ActivityKind }>,
  duration: number,
  buckets = 160,
): TimelineMark[] {
  if (duration <= 0) return [];
  const slots = new Map<number, MarkTone>();
  for (const item of items) {
    const tone = TONE[item.kind];
    if (!tone) continue;
    const ratio = Math.min(1, Math.max(0, item.at / duration));
    const slot = Math.round(ratio * buckets);
    if (slots.get(slot) !== "error") slots.set(slot, tone);
  }
  return [...slots]
    .sort(([a], [b]) => a - b)
    .map(([slot, tone]) => ({ ratio: slot / buckets, tone }));
}
