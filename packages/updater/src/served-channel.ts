import { readValue, removeValue, writeValue } from "./kv-store.js";

const STORAGE_KEY = "capuchoo.served-channel";

let cached: string | null | undefined;

/** The channel the server last answered for, or null before the first answer. */
export async function readServedChannel(): Promise<string | null> {
  if (cached === undefined) cached = (await readValue(STORAGE_KEY))?.trim() || null;
  return cached;
}

/**
 * Remembers which channel answered a check, for the next launch as well. Servers that predate
 * `served_channel` say nothing, and nothing is remembered. Never fails a check: without storage the
 * channel is known until the app closes.
 */
export async function rememberServedChannel(name: string | undefined): Promise<void> {
  const channel = name?.trim();
  if (!channel || channel === (await readServedChannel())) return;
  cached = channel;
  try {
    await writeValue(STORAGE_KEY, channel);
  } catch (error) {
    console.warn("[capuchoo] could not remember the channel that answered", error);
  }
}

/** Drops the answer once the device was moved: the next check names the channel again. */
export async function forgetServedChannel(): Promise<void> {
  cached = null;
  await removeValue(STORAGE_KEY);
}

/** @internal test hook. */
export function __resetServedChannelCache(): void {
  cached = undefined;
}
