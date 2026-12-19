export interface VersionShareRow {
  version: string;
  platform?: string;
  devices: number;
}

export interface AdoptionSlice {
  /** Null for the slice that gathers every version past the top ones. */
  version: string | null;
  devices: number;
  share: number;
}

/**
 * Devices per version, platforms summed, largest first: the top `top` versions and one slice for
 * the rest, so a long tail of old builds reads as one "other" rather than as a rainbow.
 */
export function adoptionSlices(rows: readonly VersionShareRow[], top = 4): AdoptionSlice[] {
  const byVersion = new Map<string, number>();
  for (const row of rows) {
    if (!(row.devices > 0)) continue;
    byVersion.set(row.version, (byVersion.get(row.version) ?? 0) + row.devices);
  }
  const total = [...byVersion.values()].reduce((sum, value) => sum + value, 0);
  if (total === 0) return [];
  const sorted = [...byVersion.entries()].sort((a, b) => b[1] - a[1]);
  const slices: AdoptionSlice[] = sorted
    .slice(0, top)
    .map(([version, devices]) => ({ version, devices, share: devices / total }));
  const rest = sorted.slice(top).reduce((sum, [, devices]) => sum + devices, 0);
  if (rest > 0) slices.push({ version: null, devices: rest, share: rest / total });
  return slices;
}
