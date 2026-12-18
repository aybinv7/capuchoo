/** Hold before a still finger lifts the pill. */
export const LENS_HOLD_MS = 240;
/** Sideways travel that lifts the pill at once, without waiting for the hold. */
export const LENS_SLIDE_PX = 8;
/** Mostly vertical travel past this gives the gesture up. */
export const LENS_ABANDON_PX = 16;
/** How long after a drop the click that follows it is swallowed. */
export const LENS_CLICK_GUARD_MS = 400;

/** The destination whose centre is nearest `x`; ties go to the first. `-1` with no centres. */
export function nearestIndex(centers: readonly number[], x: number): number {
  let best = -1;
  let distance = Number.POSITIVE_INFINITY;
  centers.forEach((center, index) => {
    const gap = Math.abs(center - x);
    if (gap < distance) {
      distance = gap;
      best = index;
    }
  });
  return best;
}

/**
 * Where the pill's centre may sit so that a pill `width` wide stays inside `[0, span]` with
 * `margin` to spare on each side. A pill wider than the room is centred.
 */
export function clampCenter(x: number, width: number, span: number, margin: number): number {
  const min = margin + width / 2;
  const max = span - margin - width / 2;
  if (min > max) return span / 2;
  return Math.min(max, Math.max(min, x));
}

export type LensIntent = "wait" | "lift" | "abandon";

/** What a finger that has not lifted the pill yet means, from how far it travelled. */
export function lensIntent(dx: number, dy: number): LensIntent {
  const across = Math.abs(dx);
  const down = Math.abs(dy);
  if (down > LENS_ABANDON_PX && down > across) return "abandon";
  if (across > LENS_SLIDE_PX && across >= down) return "lift";
  return "wait";
}
