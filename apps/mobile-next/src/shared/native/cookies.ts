import { CapacitorCookies } from "@capacitor/core";

/**
 * Empties the app's cookie jar. Every request here carries a token, so a cookie is only ever left
 * over from a build that signed in through Android's HTTP client. The updater still uses that
 * client, and the server refuses a cookie that comes from another origin, updates included.
 */
export async function clearCookies(): Promise<void> {
  try {
    await CapacitorCookies.clearAllCookies();
  } catch (error) {
    console.warn("[cookies] could not be cleared", error);
  }
}
