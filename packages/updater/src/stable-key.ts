import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { diagnosticPlugins } from "./optional-plugins.js";
import { Sha256 } from "./sha256.js";

/** An id a known Android 2.2 bug gave to every phone, still shipped by some ROMs. */
const SHARED_ID = "9774d56d682e549c";

const identifiesNothing = (id: string) =>
  id === "" || id === SHARED_ID || /^(0+|unknown)$/i.test(id);

/**
 * The key two installs of one app on one phone have in common, or undefined when the platform's id
 * identifies nothing.
 *
 * Hashed with the bundle identifier, so the platform id never leaves the phone, two apps cannot be
 * correlated through it, and two flavours installed side by side stay two devices.
 */
export function stableKeyOf(bundleId: string, platformId: string): string | undefined {
  const id = platformId.trim().toLowerCase();
  if (!bundleId || identifiesNothing(id)) return undefined;
  return new Sha256().update(new TextEncoder().encode(`${bundleId}:${id}`)).hex();
}

/**
 * What lets the server recognise this phone after a reinstall.
 *
 * On Android the OTA plugin keeps its device id in storage the system wipes with the app, so every
 * reinstall used to add another device to the dashboard. `Device.getId()` is `ANDROID_ID` there,
 * which survives one. On iOS the plugin's id already does, in the keychain, so nothing is sent.
 *
 * Undefined without `@capacitor/device`, or on any failure: the check then behaves as before.
 */
export async function getStableKey(): Promise<string | undefined> {
  if (Capacitor.getPlatform() !== "android") return undefined;

  try {
    const Device = diagnosticPlugins.device();
    if (!Device) return undefined;

    const [{ identifier }, { id }] = await Promise.all([Device.getId(), App.getInfo()]);
    return stableKeyOf(id, identifier);
  } catch {
    return undefined;
  }
}
