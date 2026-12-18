import { useDocumentVisibility } from "@vueuse/core";
import type { MaybeRefOrGetter } from "vue";
import { CapuchooDevice, deviceAvailable, type InstalledPackage } from "@/shared/native/device";
import { installEvents } from "./installEvents";

/**
 * What Android says is installed for the given packages. Re-read when the phone comes back to the
 * app (the person may have uninstalled from the launcher) and after any install outcome, never on
 * a timer. A browser reports nothing installed.
 */
export function useInstalledPackages(packageNames: MaybeRefOrGetter<readonly string[]>) {
  const packages = shallowRef<ReadonlyMap<string, InstalledPackage>>(new Map());
  const names = computed(() => [...new Set(toValue(packageNames))].sort());

  async function refresh(): Promise<void> {
    if (!deviceAvailable() || names.value.length === 0) {
      packages.value = new Map();
      return;
    }
    try {
      const result = await CapuchooDevice.packages({ packageNames: [...names.value] });
      packages.value = new Map(result.packages.map((row) => [row.packageName, row]));
    } catch (error) {
      console.warn("[device] package query failed", error);
    }
  }

  watch(() => names.value.join(","), refresh, { immediate: true });
  watch(useDocumentVisibility(), (state) => {
    if (state === "visible") void refresh();
  });
  watch(installEvents.last, (event) => {
    if (event && event.status !== "pending_user") void refresh();
  });

  return { packages: readonly(packages), refresh };
}
