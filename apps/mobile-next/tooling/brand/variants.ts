import { markPaths, OPTICAL_CENTRE } from "./mark.ts";
import { INK, PAPER } from "./palette.ts";

interface Canvas {
  /** Side of the square viewBox. */
  view: number;
  /** Side of the rendered image, in pixels. */
  pixels: number;
  background?: string;
  /** The mark's size as a share of the canvas's side; none draws the background alone. */
  scale?: number;
  colours?: { arc?: string; dot?: string };
}

function placeMark(canvas: Canvas): string {
  if (!canvas.scale) return "";
  const centre = canvas.view / 2;
  const factor = (canvas.view * canvas.scale) / 200;
  return (
    `<g transform="translate(${centre} ${centre}) scale(${factor})` +
    ` translate(${-OPTICAL_CENTRE.x} ${-OPTICAL_CENTRE.y})">${markPaths(canvas.colours)}</g>`
  );
}

function render(canvas: Canvas): string {
  const background = canvas.background
    ? `<rect width="${canvas.view}" height="${canvas.view}" fill="${canvas.background}"/>`
    : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${canvas.view} ${canvas.view}"` +
    ` width="${canvas.pixels}" height="${canvas.pixels}">${background}${placeMark(canvas)}</svg>\n`
  );
}

/**
 * Every source @capacitor/assets reads, by the file name it looks for. It insets both adaptive
 * layers by 16.7%, so a foreground's canvas is what a launcher shows and its safe zone is the middle
 * 92%: at 0.8 the arrow tip, the mark's farthest point, sits at 38% of the side from the centre.
 */
export const VARIANTS: Readonly<Record<string, string>> = {
  "icon-only.svg": render({ view: 200, pixels: 1024, background: PAPER, scale: 0.8 }),
  "icon-foreground.svg": render({ view: 200, pixels: 1024, scale: 0.8 }),
  "icon-background.svg": render({ view: 200, pixels: 1024, background: PAPER }),
  "splash.svg": render({ view: 1000, pixels: 2732, background: PAPER, scale: 0.32 }),
  "splash-dark.svg": render({
    view: 1000,
    pixels: 2732,
    background: INK,
    scale: 0.32,
    colours: { dot: PAPER },
  }),
};
