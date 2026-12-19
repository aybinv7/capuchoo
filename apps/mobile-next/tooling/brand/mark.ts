import { markGeometry } from "../../src/shared/brand/markGeometry.ts";
import { INK, ORANGE } from "./palette.ts";

export { OPTICAL_CENTRE } from "../../src/shared/brand/markGeometry.ts";

/** The mark as SVG markup for the launcher icons; the geometry is the app's own. */
export function markPaths(colours: { arc?: string; dot?: string } = {}): string {
  const arc = colours.arc ?? ORANGE;
  const dot = colours.dot ?? INK;
  const mark = markGeometry();
  return [
    `<path d="${mark.arc}"`,
    ` fill="none" stroke="${arc}" stroke-width="${mark.stroke}" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<path d="${mark.arrow}" fill="${arc}" stroke="${arc}"`,
    ` stroke-width="${mark.arrowRounding}" stroke-linejoin="round"/>`,
    `<circle cx="${mark.dot.cx}" cy="${mark.dot.cy}" r="${mark.dot.r}" fill="${dot}"/>`,
  ].join("");
}
