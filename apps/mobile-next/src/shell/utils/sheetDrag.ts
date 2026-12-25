/** The share of a sheet's height that must be dragged away for letting go to close it. */
const DISMISS_SHARE = 0.25;
/** A flick at least this fast, in px/ms, closes it however short it was. */
const DISMISS_VELOCITY = 0.5;
/** Shorter than this is a tap that moved, whatever its speed. */
const MIN_TRAVEL = 12;

export interface SheetRelease {
  /** How far towards its edge the sheet was dragged, in px. */
  travel: number;
  height: number;
  /** Speed towards the edge when the finger left, in px/ms; negative when it was coming back. */
  velocity: number;
}

/** Whether letting go of a dragged sheet closes it rather than settling it back. */
export function shouldDismiss({ travel, height, velocity }: SheetRelease): boolean {
  if (travel < MIN_TRAVEL || velocity <= -DISMISS_VELOCITY) return false;
  return velocity >= DISMISS_VELOCITY || travel >= height * DISMISS_SHARE;
}
