import { meApi } from "@/shared/api/me";
import type { NotificationPreferences } from "@/shared/api/types";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { credentialsOf, useSession } from "@/shared/session/useSession";

/**
 * Which kinds this account pushes to the phone. Read from the server each time the page opens -
 * it is per server and small - and changed optimistically, reverting if the server refuses.
 */
export function usePushPreferences() {
  const session = useSession();
  const snackbar = useSnackbar();
  const failure = useApiFailure();
  const preferences = shallowRef<NotificationPreferences | null>(null);
  const error = ref<string | null>(null);
  const loading = ref(false);

  async function load(): Promise<void> {
    const accountId = session.accountId.value;
    const credentials = accountId ? credentialsOf(accountId) : null;
    if (!credentials) return;
    loading.value = true;
    error.value = null;
    try {
      preferences.value = await meApi.preferences(credentials);
    } catch (cause) {
      error.value = failure.describe(cause);
    } finally {
      loading.value = false;
    }
  }

  async function set(kind: string, push: boolean): Promise<void> {
    const accountId = session.accountId.value;
    const credentials = accountId ? credentialsOf(accountId) : null;
    const before = preferences.value;
    if (!credentials || !before) return;
    preferences.value = {
      ...before,
      kinds: before.kinds.map((row) => (row.kind === kind ? { ...row, push } : row)),
    };
    try {
      await meApi.setPreference(credentials, kind, push);
    } catch (cause) {
      preferences.value = before;
      void snackbar.show({ message: failure.describe(cause) });
    }
  }

  watch(session.accountId, load, { immediate: true });

  return { preferences, error, loading, set, reload: load };
}
