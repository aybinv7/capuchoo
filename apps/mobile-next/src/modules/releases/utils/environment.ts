import type { FlavourKey } from "../composables/useFlavours";

/**
 * The dot each environment wears, in the same signals `EnvironmentTag` uses: dev a selection,
 * staging a mark, prod what is live, and no flavour neutral.
 */
export const ENVIRONMENT_DOTS: Readonly<Record<FlavourKey, string>> = {
  dev: "bg-select",
  staging: "bg-mark",
  prod: "bg-live",
  none: "bg-outline",
};
