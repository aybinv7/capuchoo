/** Units of the mark's own 200 x 200 box. */
const STROKE = 30;
const ARROW_LENGTH = 34;
const ARROW_HALF_WIDTH = 25;
const ARROW_ROUNDING = 12;
const DOT_RADIUS = 15.5;

const BEND = { x: 110, y: 58 };
const ARROW_BASE = { x: 121, y: 51 };
const DOT = { x: 97, y: 100 };

/** The mark's optical centre: the arrow pulls it up and right of the box's. */
export const OPTICAL_CENTRE = { x: 96, y: 104 };

export interface MarkGeometry {
  arc: string;
  arrow: string;
  dot: { cx: number; cy: number; r: number };
  stroke: number;
  arrowRounding: number;
}

const point = (x: number, y: number) => `${x.toFixed(2)} ${y.toFixed(2)}`;

/**
 * The Capuchoo mark: a C that bends into an update arrow around a dot - the original logo, redrawn
 * with one stroke weight, round terminals and a softened arrowhead. The top arm leaves along the
 * arrow's own direction, so the head grows out of the stroke instead of sitting on it. Shared by
 * the launcher-icon tooling and the app, so the splash draws exactly the icon that opened it.
 */
export function markGeometry(): MarkGeometry {
  const length = Math.hypot(ARROW_BASE.x - BEND.x, ARROW_BASE.y - BEND.y);
  const ux = (ARROW_BASE.x - BEND.x) / length;
  const uy = (ARROW_BASE.y - BEND.y) / length;
  const tip = point(ARROW_BASE.x + ARROW_LENGTH * ux, ARROW_BASE.y + ARROW_LENGTH * uy);
  const left = point(ARROW_BASE.x - ARROW_HALF_WIDTH * uy, ARROW_BASE.y + ARROW_HALF_WIDTH * ux);
  const right = point(ARROW_BASE.x + ARROW_HALF_WIDTH * uy, ARROW_BASE.y - ARROW_HALF_WIDTH * ux);
  return {
    arc: `M136 142 H88 A42 42 0 0 1 88 58 H100 Q${point(BEND.x, BEND.y)} ${point(ARROW_BASE.x, ARROW_BASE.y)}`,
    arrow: `M${left} L${tip} L${right} Z`,
    dot: { cx: DOT.x, cy: DOT.y, r: DOT_RADIUS },
    stroke: STROKE,
    arrowRounding: ARROW_ROUNDING,
  };
}
