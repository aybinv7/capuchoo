import { readonly, shallowRef } from "vue";
import type { InstallEvent } from "@/shared/native/device";

const last = shallowRef<InstallEvent | null>(null);
const pending = shallowRef<string | null>(null);

/**
 * The last answer Android gave about an install, and which download is waiting on it. One install
 * runs at a time - Android shows one confirmation - so one pending key is the whole state.
 */
export const installEvents = {
  last: readonly(last),
  pending: readonly(pending),
  record(event: InstallEvent): void {
    last.value = event;
    if (event.status !== "pending_user") pending.value = null;
  },
  begin(key: string): void {
    pending.value = key;
  },
  end(): void {
    pending.value = null;
  },
};
