import {
  CONTRAST,
  createScheme,
  resolveRoles,
  type ColorRole,
  type ColorRoles,
} from "@cavulsqa/m3e";
import type { PaletteDefinition } from "@/app/theme.config";

/** The roles an accent seed owns. Everything else - surfaces, outlines, secondary - stays paper. */
const ACCENT_ROLES: readonly ColorRole[] = [
  "primary",
  "on-primary",
  "primary-container",
  "on-primary-container",
  "inverse-primary",
  "primary-fixed",
  "primary-fixed-dim",
  "on-primary-fixed",
  "on-primary-fixed-variant",
  "surface-tint",
];

/** What a palette changes on top of the scheme its surfaces seed generates, in one mode. */
export function paletteOverrides(
  palette: PaletteDefinition,
  isDark: boolean,
  contrast: number,
): Partial<ColorRoles> {
  const roles: Partial<ColorRoles> = {};
  if (palette.accent) {
    const accent = resolveRoles(createScheme({ ...palette.accent, isDark, contrast }));
    for (const role of ACCENT_ROLES) roles[role] = accent[role];
  }
  if (palette.exact && contrast === CONTRAST.standard)
    Object.assign(roles, isDark ? palette.exact.dark : palette.exact.light);
  return roles;
}

/** Every role a palette paints in one mode - what the screen will actually show. */
export function resolvePalette(
  palette: PaletteDefinition,
  isDark: boolean,
  contrast: number = CONTRAST.standard,
): ColorRoles {
  return {
    ...resolveRoles(createScheme({ ...palette.surfaces, isDark, contrast })),
    ...paletteOverrides(palette, isDark, contrast),
  };
}

function block(selector: string, roles: Partial<ColorRoles>): string {
  const body = Object.entries(roles)
    .map(([role, value]) => `--md-sys-color-${role}:${value};`)
    .join("");
  return body ? `${selector}{${body}}` : "";
}

/**
 * The overrides as CSS, on the same selectors the generated scheme uses. It is placed after that
 * scheme, so equal specificity lets it win without `!important`. Empty for a palette that only
 * seeds its surfaces.
 */
export function paletteStylesheet(palette: PaletteDefinition, contrast: number): string {
  return (
    block(":root", paletteOverrides(palette, false, contrast)) +
    block(":root.dark", paletteOverrides(palette, true, contrast))
  );
}
