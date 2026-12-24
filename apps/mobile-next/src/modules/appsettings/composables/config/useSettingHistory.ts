import { toChangeRow } from "@/domains/appSettings/appSettings.mappers";
import {
  listSettingChanges,
  saveSettingChanges,
} from "@/domains/appSettings/appSettings.repository";
import { appSettingsApi } from "@/shared/api/appSettings";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { useServerFetch } from "@/shared/query/useServerFetch";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { configKeys } from "./configKeys";

/** Who changed one setting, from what to what, newest first. Reads `setting_change`. */
export function useSettingHistory(settingKey: string) {
  const { app } = useWorkspace();
  const { t } = useI18n();

  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      if (!current) return [];
      return listSettingChanges(getDatabase().db, current.accountId, current.id, settingKey);
    },
    {
      tables: ["setting_change"],
      queryKey: () => [
        "app-settings:config-history",
        app.value?.accountId,
        app.value?.id,
        settingKey,
      ],
      debounce: 50,
    },
  );

  const fetch = useServerFetch({
    key: () =>
      app.value ? configKeys.history(app.value.accountId, app.value.id, settingKey) : null,
    run: async (signal) => {
      const current = app.value;
      const credentials = current ? credentialsOf(current.accountId) : null;
      if (!current || !credentials) throw new Error(t("api.unauthorized"));
      const rows = await appSettingsApi.history({ ...credentials, signal }, current.id, settingKey);
      await saveSettingChanges(
        rdb,
        current.accountId,
        current.id,
        settingKey,
        rows.map((row) => toChangeRow(current.accountId, current.id, settingKey, row)),
      );
    },
  });

  return {
    changes: computed(() => query.data.value ?? []),
    loaded: computed(() => query.data.value !== null),
    loading: fetch.loading,
    error: fetch.error,
    refresh: fetch.refresh,
  };
}
