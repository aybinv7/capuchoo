import { useIntervalFn } from "@vueuse/core";
import { useAccess } from "@/shared/access/useAccess";
import { liveApi } from "@/shared/api/live";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

export const LIVE_MINUTES = [5, 15, 30, 60] as const;

/**
 * Whether a device's rule has it streaming, and the switch that starts or ends it. Read from the
 * server when the screen opens rather than synced: a live window lasts minutes and is only ever
 * asked about here. Starting one is a developer's call, as on the server.
 */
export function useDeviceLiveSwitch(deviceUuid: Ref<string | null>) {
  const { app } = useWorkspace();
  const access = useAccess();
  const snackbar = useSnackbar();
  const failure = useApiFailure();
  const liveUntil = ref<number | null>(null);
  const pending = ref(false);
  const now = ref(Date.now());
  useIntervalFn(() => (now.value = Date.now()), 1000);

  function credentials() {
    const current = app.value;
    return current ? { appId: current.id, credentials: credentialsOf(current.accountId) } : null;
  }

  async function load(): Promise<void> {
    const target = credentials();
    const device = deviceUuid.value;
    if (!target?.credentials || !device) return;
    try {
      const { rules } = await liveApi.rules(target.credentials, target.appId);
      const rule = rules.find((row) => row.scope === "device" && row.device_uuid === device);
      liveUntil.value = rule?.live_until ? Date.parse(rule.live_until) : null;
    } catch (error) {
      console.warn("[live] could not read the device's rule", error);
    }
  }

  async function goLive(minutes: number | null): Promise<void> {
    const target = credentials();
    const device = deviceUuid.value;
    if (!target?.credentials || !device || pending.value) return;
    pending.value = true;
    try {
      await liveApi.setLive(target.credentials, target.appId, device, minutes);
      liveUntil.value = minutes === null ? null : Date.now() + minutes * 60_000;
      void load();
    } catch (error) {
      void snackbar.show({ message: failure.describe(error) });
    } finally {
      pending.value = false;
    }
  }

  watch(deviceUuid, () => void load(), { immediate: true });

  return {
    live: computed(() => liveUntil.value !== null && liveUntil.value > now.value),
    remainingMs: computed(() => Math.max(0, (liveUntil.value ?? 0) - now.value)),
    canSwitch: computed(() => access.allows("developer")),
    pending,
    goLive,
  };
}
