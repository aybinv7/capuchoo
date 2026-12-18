import type { Environment } from "@/shared/database/schema";

export type FlavourKey = Environment | "none";

const ORDER: readonly FlavourKey[] = ["dev", "staging", "prod", "none"];

export function flavourKey(flavour: Environment | null): FlavourKey {
  return flavour ?? "none";
}

/**
 * The flavours present among an app's builds, in release order: dev, staging, prod, then builds
 * that carry none. An app that never declared flavours gets one group and no tabs to choose from.
 */
export function flavoursPresent(
  rows: ReadonlyArray<{ flavour: Environment | null }>,
): FlavourKey[] {
  const seen = new Set(rows.map((row) => flavourKey(row.flavour)));
  return ORDER.filter((key) => seen.has(key));
}
