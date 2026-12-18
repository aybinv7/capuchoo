import type { CapacitorConfig } from "@capacitor/cli";
import { capuchooUpdaterConfig } from "@capuchoo/updater/capacitor";
import { existsSync } from "node:fs";
import { join } from "node:path";

/**
 * Node's own env loader, so no dotenv. It never overwrites a variable already set, which gives the
 * precedence: the shell (a Capuchoo flavour build exports its flavour's values) over `.env.local`
 * over `.env` over the flavour file in `build/`, when the app has one.
 */
function loadEnv(file: string): void {
  const path = join(__dirname, file);
  if (existsSync(path)) process.loadEnvFile(path);
}

loadEnv(".env.local");
loadEnv(".env");
const ENVIRONMENT = process.env.VITE_ENVIRONMENT || "dev";
loadEnv(`build/${ENVIRONMENT}/.env.${ENVIRONMENT}`);

/** A flavour built for distribution never points at a laptop, whatever `.env.local` says. */
const DISTRIBUTED = new Set(["staging", "prod"]);

const liveReload = process.env.VITE_LIVE_RELOAD === "true" && !DISTRIBUTED.has(ENVIRONMENT);

/**
 * Live reload: the installed debug app loads the dev server instead of its bundled files, so an
 * edit shows on the device without a rebuild. With `adb reverse tcp:5173 tcp:5173` the device's
 * localhost is this machine's, so the default host needs no IP and no shared network.
 */
function liveReloadUrl(): string | undefined {
  if (!liveReload) return undefined;
  const scheme = process.env.VITE_LIVE_RELOAD_SCHEME || "http";
  const host = process.env.VITE_LIVE_RELOAD_HOST || "localhost";
  const port = process.env.VITE_LIVE_RELOAD_PORT || "5173";
  return `${scheme}://${host}:${port}`;
}

/**
 * Capuchoo updates itself through Capuchoo once a flavour names its server and channel. Until then
 * the plugin is switched off explicitly: left unconfigured it would check for updates and report
 * statistics to Capgo's own cloud, because those are its defaults.
 */
function updaterConfig() {
  const apiUrl = process.env.VITE_UPDATE_API_URL;
  const channel = process.env.VITE_UPDATE_CHANNEL;
  if (apiUrl?.trim() && channel?.trim()) return capuchooUpdaterConfig({ apiUrl, channel });
  return { autoUpdate: false, updateUrl: "", statsUrl: "", channelUrl: "" };
}

const config: CapacitorConfig = {
  appId: process.env.VITE_APP_ID || "com.ayb.capuchoo",
  appName: process.env.VITE_APP_NAME || "Capuchoo",
  webDir: "dist",
  server: {
    url: liveReloadUrl(),
    cleartext: liveReload,
  },
  plugins: {
    SplashScreen: { launchAutoHide: false },
    Keyboard: { resizeOnFullScreen: true },
    CapacitorSQLite: { androidIsEncryption: false },
    CapacitorUpdater: updaterConfig(),
  },
};

export default config;
