import type { SchemeVariant } from "@cavulsqa/m3e";

/**
 * The CapuBridge "Bench" identity expressed through M3: ink on paper. `monochrome` turns the seed
 * into neutral surfaces and an ink primary (near-black on light, near-white on dark), so colour is
 * left free to carry meaning only - live, recording, selection, status - exactly as Bench does.
 * Monochrome runs on the 2021 colour rules; the 2025 rules only change chroma, which monochrome
 * discards anyway.
 */
export const BRAND_SEED = "#7a7667";

/** The mark's own orange: the logo is the one colour on screen that is not a signal. */
export const BRAND_MARK_COLOR = "#DD6B3D";

/** The launch surfaces, the same paper and ink the native splash is rendered on. */
export const BRAND_PAPER = "#F3EEE3";
export const BRAND_INK = "#1D1B17";

export const DEFAULT_VARIANT: SchemeVariant = "monochrome";

/**
 * Bench's signal colours as M3 custom groups, each published as `X`, `on-X`, `X-container` and
 * `on-X-container`. Not harmonised: a signal that drifts toward the seed stops reading as itself,
 * and against a monochrome seed harmonising would grey them out.
 */
export const EXTRA_COLORS = {
  live: "#c6ed47",
  rec: "#ef5a43",
  select: "#7cc4f5",
  mark: "#e9c46a",
  success: "#5fd39a",
  warning: "#f2b54a",
} as const;

export type SignalColor = keyof typeof EXTRA_COLORS;

export const HARMONIZE_EXTRAS = false;

export const TYPEFACE = `"IBM Plex Sans Variable", "IBM Plex Sans", Roboto, "Noto Sans", "Noto Sans Arabic", system-ui, sans-serif`;

export const MONO_TYPEFACE = `"IBM Plex Mono", ui-monospace, "Cascadia Mono", "Roboto Mono", monospace`;
