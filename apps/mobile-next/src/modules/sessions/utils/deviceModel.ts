/** The model a recorder reported in its device JSON, or `fallback` when it named none. */
export function deviceModel(deviceJson: string, fallback: string): string {
  try {
    const device = JSON.parse(deviceJson) as { model?: unknown };
    return typeof device.model === "string" && device.model ? device.model : fallback;
  } catch {
    return fallback;
  }
}
