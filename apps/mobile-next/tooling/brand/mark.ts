import { INK, ORANGE } from "./palette.ts";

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

const point = (x: number, y: number) => `${x.toFixed(2)} ${y.toFixed(2)}`;

/**
 * The Capuchoo mark: a C that bends into an update arrow around a dot - the original logo, redrawn
 * with one stroke weight, round terminals and a softened arrowhead. The top arm leaves along the
 * arrow's own direction, so the head grows out of the stroke instead of sitting on it.
 */
export function markPaths(colours: { arc?: string; dot?: string } = {}): string {
  const arc = colours.arc ?? ORANGE;
  const dot = colours.dot ?? INK;
  const length = Math.hypot(ARROW_BASE.x - BEND.x, ARROW_BASE.y - BEND.y);
  const ux = (ARROW_BASE.x - BEND.x) / length;
  const uy = (ARROW_BASE.y - BEND.y) / length;
  const tip = point(ARROW_BASE.x + ARROW_LENGTH * ux, ARROW_BASE.y + ARROW_LENGTH * uy);
  const left = point(ARROW_BASE.x - ARROW_HALF_WIDTH * uy, ARROW_BASE.y + ARROW_HALF_WIDTH * ux);
  const right = point(ARROW_BASE.x + ARROW_HALF_WIDTH * uy, ARROW_BASE.y - ARROW_HALF_WIDTH * ux);

  return [
    `<path d="M136 142 H88 A42 42 0 0 1 88 58 H100 Q${point(BEND.x, BEND.y)} ${point(ARROW_BASE.x, ARROW_BASE.y)}"`,
    ` fill="none" stroke="${arc}" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<path d="M${left} L${tip} L${right} Z" fill="${arc}" stroke="${arc}"`,
    ` stroke-width="${ARROW_ROUNDING}" stroke-linejoin="round"/>`,
    `<circle cx="${DOT.x}" cy="${DOT.y}" r="${DOT_RADIUS}" fill="${dot}"/>`,
  ].join("");
}
