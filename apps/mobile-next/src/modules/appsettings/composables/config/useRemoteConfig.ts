import type { SettingChannel } from "@capuchoo/core";
import { listAppSettings, saveAppSettings } from "@/domains/appSettings/appSettings.repository";
import { toSettingRow, type AppSetting } from "@/domains/appSettings/appSettings.mappers";
import { listChannels } from "@/domains/catalog/catalog.repository";
import { byImportance } from "@/domains/catalog/channelOrder";
import { deliverBlock, type DeliverBlock } from "@/shared/access/deliverBlock";
import { useAccess } from "@/shared/access/useAccess";
import { appSettingsApi } from "@/shared/api/appSettings";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { useServerFetch } from "@/shared/query/useServerFetch";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { reachesProduction } from "../../utils/config/valueChange";
import { configKeys } from "./configKeys";

/**
 * The settings of the app in context with what every channel is served, read from SQLite and synced
 * when a screen that shows them opens. Reads `app_setting` and `channel`.
 */
export function useRemoteConfig() {
  const { app } = useWorkspace();
  const access = useAccess();
  const { t } = useI18n();

  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      if (!current) return null;
      const { db } = getDatabase();
      const [settings, channels] = await Promise.all([
        listAppSettings(db, current.accountId, current.id),
        listChannels(db, current.accountId, current.id),
      ]);
      return {
        appId: current.id,
        settings,
        channels: channels.sort(byImportance).map(({ name, environment }): SettingChannel => ({
          name,
          environment: environment ?? "dev",
        })),
      };
    },
    {
      tables: ["app_setting", "channel"],
      queryKey: () => ["app-settings:config-rows", app.value?.accountId, app.value?.id],
      debounce: 50,
    },
  );

  /** Another app's rows stay in the query until this one's arrive; those must not be shown. */
  const facts = computed(() =>
    app.value && query.data.value?.appId === app.value.id ? query.data.value : null,
  );
  const settings = computed(() => facts.value?.settings ?? []);
  const channels = computed(() => facts.value?.channels ?? []);

  const fetch = useServerFetch({
    key: () => (app.value ? configKeys.list(app.value.accountId, app.value.id) : null),
    run: async (signal) => {
      const current = app.value;
      const credentials = current ? credentialsOf(current.accountId) : null;
      if (!current || !credentials) throw new Error(t("api.unauthorized"));
      const response = await appSettingsApi.list({ ...credentials, signal }, current.id);
      await saveAppSettings(
        rdb,
        current.accountId,
        current.id,
        response.settings.map((row) => toSettingRow(current.accountId, current.id, row)),
      );
      return response.untyped.length;
    },
  });

  /** Why this person cannot change what `channel` gets (null: the default), or null. */
  function blockOf(setting: AppSetting, channel: string | null): DeliverBlock | null {
    return deliverBlock(
      access.role.value,
      app.value?.prodRole ?? "admin",
      reachesProduction(channels.value, setting, channel),
    );
  }

  return {
    app,
    settings,
    channels,
    find: (key: string) => settings.value.find((setting) => setting.key === key) ?? null,
    loaded: computed(() => facts.value !== null),
    loading: fetch.loading,
    error: fetch.error,
    refresh: fetch.refresh,
    /** Older entries nobody gave a type yet; only the dashboard can. */
    untyped: computed(() => fetch.data.value ?? 0),
    canChange: computed(() => access.allows("developer")),
    canDefine: computed(() => access.allows("admin")),
    blockOf,
  };
}

export type RemoteConfig = ReturnType<typeof useRemoteConfig>;
