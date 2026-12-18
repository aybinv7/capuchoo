import { CONTRAST } from "@cavulsqa/m3e";

export type ContrastChoice = "standard" | "medium" | "high";
export type ModeChoice = "system" | "light" | "dark";
export type MotionChoice = "system" | "reduced" | "full";

/**
 * What a person may change about the look. The palette itself is the brand and is not a setting:
 * seed and variant live in `src/app/theme.config.ts`.
 */
export interface ThemeSettings {
  contrast: ContrastChoice;
  mode: ModeChoice;
  motion: MotionChoice;
}

export const DEFAULT_THEME: Readonly<ThemeSettings> = {
  contrast: "standard",
  mode: "system",
  motion: "system",
};

export const CONTRAST_LEVELS: Readonly<Record<ContrastChoice, number>> = {
  standard: CONTRAST.standard,
  medium: CONTRAST.medium,
  high: CONTRAST.high,
};

const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  typeof value === "string" && (options as readonly string[]).includes(value)
    ? (value as T)
    : fallback;

/**
 * Settings read back from storage are untrusted text: an older build or a hand-edited value. Every
 * field falls back on its own, so one bad value never costs the user the rest of their choices.
 */
export function parseThemeSettings(raw: unknown): ThemeSettings {
  const value = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    contrast: oneOf(
      value.contrast,
      ["standard", "medium", "high"] as const,
      DEFAULT_THEME.contrast,
    ),
    mode: oneOf(value.mode, ["system", "light", "dark"] as const, DEFAULT_THEME.mode),
    motion: oneOf(value.motion, ["system", "reduced", "full"] as const, DEFAULT_THEME.motion),
  };
}

export function reducedMotionOverride(motion: MotionChoice): boolean | null {
  if (motion === "system") return null;
  return motion === "reduced";
}
