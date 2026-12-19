import type { ColorRole, SchemeVariant } from "@cavulsqa/m3e";

/**
 * The CapuBridge "Bench" identity expressed through M3: ink on paper. `monochrome` turns the seed
 * into neutral surfaces and an ink primary (near-black on light, near-white on dark), so colour is
 * left free to carry meaning only - live, recording, selection, status - exactly as Bench does.
 * Monochrome runs on the 2021 colour rules; the 2025 rules only change chroma, which monochrome
 * discards anyway.
 */
export const BRAND_SEED = "#7a7667";

export const DEFAULT_VARIANT: SchemeVariant = "monochrome";

export type PaletteId = "bench" | "capuchoo" | "sage" | "harbor" | "plum";

export const PALETTE_IDS: readonly PaletteId[] = ["bench", "capuchoo", "sage", "harbor", "plum"];

export const DEFAULT_PALETTE: PaletteId = "bench";

interface SeedSource {
  seed: string;
  variant: SchemeVariant;
}

type ExactRoles = Readonly<Partial<Record<ColorRole, string>>>;

/**
 * One look. `surfaces` generates every role; `accent`, when present, regenerates the primary family
 * from its own seed, so a saturated accent sits on neutral paper instead of tinting every surface.
 * `exact` pins roles to hand-picked values at standard contrast only: a person who asked for more
 * contrast gets the generated ladder, which M3 guarantees, rather than the pinned one, which it
 * cannot.
 */
export interface PaletteDefinition {
  surfaces: SeedSource;
  accent?: SeedSource;
  exact?: { light: ExactRoles; dark: ExactRoles };
}

/**
 * `capuchoo` is the dashboard's own palette - Claude's warm paper and terracotta - carried over
 * role by role from `apps/dashboard/src/assets/styles/main.css`. Two values moved on purpose: the
 * light primary is darker than the dashboard's `#c96442`, which carries white text at 3.9:1, and
 * the dark primary carries ink instead of white for the same reason. Every pairing here is 4.5:1
 * or better for text and 3:1 for outlines.
 */
export const PALETTES: Readonly<Record<PaletteId, PaletteDefinition>> = {
  bench: { surfaces: { seed: BRAND_SEED, variant: DEFAULT_VARIANT } },
  capuchoo: {
    surfaces: { seed: "#8a8470", variant: "neutral" },
    accent: { seed: "#c96442", variant: "fidelity" },
    exact: {
      light: {
        primary: "#b4552f",
        "on-primary": "#ffffff",
        "primary-container": "#fcdbcb",
        "on-primary-container": "#632914",
        "inverse-primary": "#ea906d",
        "surface-tint": "#b4552f",
        background: "#faf9f5",
        "on-background": "#1f1e1d",
        surface: "#faf9f5",
        "surface-bright": "#faf9f5",
        "surface-dim": "#e2e0d7",
        "surface-container-lowest": "#ffffff",
        "surface-container-low": "#f5f4ee",
        "surface-container": "#f0eee6",
        "surface-container-high": "#e9e6dc",
        "surface-container-highest": "#e3e0d5",
        "surface-variant": "#e9e6dc",
        "on-surface": "#1f1e1d",
        "on-surface-variant": "#5f5e58",
        outline: "#8b897f",
        "outline-variant": "#dad9d4",
        "secondary-container": "#e9e6dc",
        "on-secondary-container": "#3d3929",
      },
      dark: {
        primary: "#d97757",
        "on-primary": "#1f1e1d",
        "primary-container": "#663625",
        "on-primary-container": "#fbd5c2",
        "inverse-primary": "#b4552f",
        "surface-tint": "#d97757",
        background: "#262624",
        "on-background": "#eeece4",
        surface: "#262624",
        "surface-bright": "#40403d",
        "surface-dim": "#1f1e1d",
        "surface-container-lowest": "#1b1b19",
        "surface-container-low": "#2a2a29",
        "surface-container": "#2e2e2d",
        "surface-container-high": "#373735",
        "surface-container-highest": "#40403d",
        "surface-variant": "#3e3e38",
        "on-surface": "#eeece4",
        "on-surface-variant": "#b7b5a9",
        outline: "#8c8a80",
        "outline-variant": "#3e3e38",
      },
    },
  },
  sage: {
    surfaces: { seed: "#7d8271", variant: "neutral" },
    accent: { seed: "#4f7a52", variant: "tonalSpot" },
  },
  harbor: {
    surfaces: { seed: "#737a82", variant: "neutral" },
    accent: { seed: "#2f6aa3", variant: "tonalSpot" },
  },
  plum: {
    surfaces: { seed: "#80767f", variant: "neutral" },
    accent: { seed: "#8a4f7d", variant: "tonalSpot" },
  },
};

/** The mark's own orange: the logo is the one colour on screen that is not a signal. */
export const BRAND_MARK_COLOR = "#DD6B3D";

/** The launch surfaces, the same paper and ink the native splash is rendered on. */
export const BRAND_PAPER = "#F3EEE3";
export const BRAND_INK = "#1D1B17";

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
