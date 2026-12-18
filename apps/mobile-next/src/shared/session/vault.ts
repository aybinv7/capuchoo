import { Capacitor } from "@capacitor/core";
import { SecureStorage } from "@aparajita/capacitor-secure-storage";

const KEY = "capuchoo.vault";
const INSECURE_KEY = `${KEY}.insecure`;

/** One signed-in user on one server. `token` is null once the server refused it or it expired. */
export interface VaultEntry {
  id: string;
  endpoint: string;
  userId: string;
  email: string;
  token: string | null;
  expiresAt: string | null;
}

export function accountIdOf(endpoint: string, userId: string): string {
  return `${endpoint}#${userId}`;
}

function isEntry(value: unknown): value is VaultEntry {
  const entry = value as Partial<VaultEntry> | null;
  return (
    typeof entry?.id === "string" &&
    typeof entry.endpoint === "string" &&
    typeof entry.userId === "string" &&
    typeof entry.email === "string"
  );
}

/**
 * Bearer tokens live in the Android Keystore through secure storage: in SharedPreferences or
 * localStorage they are readable by anything with a backup or a debugger. A browser has no
 * keystore, so `vp dev` keeps them in localStorage under a key that says so.
 */
async function readRaw(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return localStorage.getItem(INSECURE_KEY);
  const value = await SecureStorage.getItem(KEY);
  return typeof value === "string" ? value : null;
}

async function writeRaw(value: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    localStorage.setItem(INSECURE_KEY, value);
    return;
  }
  await SecureStorage.setItem(KEY, value);
}

export async function readVault(): Promise<VaultEntry[]> {
  const raw = await readRaw();
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed.filter(isEntry) : [];
}

export async function writeVault(entries: readonly VaultEntry[]): Promise<void> {
  await writeRaw(JSON.stringify(entries));
}
