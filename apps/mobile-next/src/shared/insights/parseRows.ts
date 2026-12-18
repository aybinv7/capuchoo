/** A JSON array column read back, keeping only the rows that have what the screen needs. */
export function parseRows<T>(
  json: string | null | undefined,
  keep: (row: unknown) => row is T,
): T[] {
  if (!json) return [];
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter(keep) : [];
  } catch {
    return [];
  }
}
