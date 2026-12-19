import { describe, expect, test } from "vite-plus/test";
import { CONTRAST } from "@cavulsqa/m3e";
import { PALETTE_IDS, PALETTES } from "../src/app/theme.config.js";
import {
  paletteOverrides,
  paletteStylesheet,
  resolvePalette,
} from "../src/shared/utils/theme/palette.js";
import { DEFAULT_THEME, parseThemeSettings } from "../src/shared/utils/theme/themeSettings.js";

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((at) => {
    const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

describe("palettes", () => {
  test("bench changes nothing on top of its generated scheme", () => {
    expect(paletteStylesheet(PALETTES.bench, CONTRAST.standard)).toBe("");
  });

  test("an accent palette overrides the primary family in both modes, and nothing else", () => {
    const css = paletteStylesheet(PALETTES.sage, CONTRAST.standard);
    expect(css.startsWith(":root{")).toBe(true);
    expect(css).toContain(":root.dark{");
    expect(css).toContain("--md-sys-color-primary:");
    expect(css).not.toContain("--md-sys-color-surface:");
  });

  test("capuchoo pins the dashboard's paper at standard contrast, and lets M3 decide above it", () => {
    expect(paletteOverrides(PALETTES.capuchoo, false, CONTRAST.standard).surface).toBe("#faf9f5");
    expect(paletteOverrides(PALETTES.capuchoo, true, CONTRAST.standard).surface).toBe("#262624");
    expect(paletteOverrides(PALETTES.capuchoo, false, CONTRAST.high).surface).toBeUndefined();
  });

  test.each(PALETTE_IDS.flatMap((id) => [false, true].map((dark) => [id, dark] as const)))(
    "%s (dark: %s) keeps text readable on its own surfaces",
    (id, dark) => {
      const roles = resolvePalette(PALETTES[id], dark);
      expect(contrast(roles["on-primary"], roles.primary)).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(roles["on-primary-container"], roles["primary-container"]),
      ).toBeGreaterThanOrEqual(4.5);
      expect(contrast(roles["on-surface"], roles.surface)).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(roles["on-surface-variant"], roles["surface-container-high"]),
      ).toBeGreaterThanOrEqual(4.5);
      expect(contrast(roles.outline, roles.surface)).toBeGreaterThanOrEqual(3);
    },
  );

  test("a stored palette that no longer exists falls back without costing the other choices", () => {
    const parsed = parseThemeSettings({ palette: "neon", mode: "dark" });
    expect(parsed.palette).toBe(DEFAULT_THEME.palette);
    expect(parsed.mode).toBe("dark");
    expect(parseThemeSettings({ palette: "capuchoo" }).palette).toBe("capuchoo");
  });
});
