import { useMutation } from "@tanstack/vue-query";
import { removeAppSetting, upsertAppSetting } from "@/domains/appSettings/appSettings.repository";
import { toSettingRow, type AppSetting } from "@/domains/appSettings/appSettings.mappers";
import {
  appSettingsApi,
  type NewSetting,
  type ServerSetting,
  type SettingEdit,
} from "@/shared/api/appSettings";
import type { Credentials } from "@/shared/api/http";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { rdb } from "@/shared/database";
import { queryClient } from "@/shared/query/queryClient";
import { credentialsOf } from "@/shared/session/useSession";
import { appSync } from "@/shared/sync/appSync";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { settingRefusal, type SettingRefusal } from "../../utils/config/refusal";
import type { ValueChange } from "../../utils/config/valueChange";
import { configKeys } from "./configKeys";

interface Scope {
  accountId: string;
  appId: string;
  credentials: Credentials;
}

/**
 * Every way to change an app's settings, one at a time. The server's answer is written to SQLite and
 * the list is read again after each try, refused or not: a refusal means something moved, and a
 * timeout may hide a change that was made. The last refusal stays in `refusal` for the screen to
 * explain next to what was being changed.
 */
export function useSettingWrites() {
  const { app } = useWorkspace();
  const { t } = useI18n();
  const haptics = useHaptics();
  const failure = useApiFailure();
  const refusal = shallowRef<SettingRefusal | null>(null);

  function scope(): Scope {
    const current = app.value;
    const credentials = current ? credentialsOf(current.accountId) : null;
    if (!current || !credentials) throw new Error(t("api.unauthorized"));
    return { accountId: current.accountId, appId: current.id, credentials };
  }

  const change = useMutation({
    mutationFn: ({ target, task }: { target: Scope; task: (target: Scope) => Promise<void> }) =>
      task(target),
    onSuccess: () => haptics.confirm(),
    onError: (cause, { target }) => {
      refusal.value = settingRefusal(cause);
      if (refusal.value.kind !== "other")
        void appSync.run(target.accountId, target.appId).catch(() => undefined);
    },
    onSettled: (_data, _error, { target }) => {
      void queryClient.invalidateQueries({
        queryKey: configKeys.root(target.accountId, target.appId),
      });
    },
  });

  async function run(task: (target: Scope) => Promise<void>): Promise<boolean> {
    if (change.isPending.value) return false;
    refusal.value = null;
    try {
      await change.mutateAsync({ target: scope(), task });
      return true;
    } catch (cause) {
      refusal.value ??= { kind: "other", cause };
      return false;
    }
  }

  const store = async (target: Scope, answer: Promise<ServerSetting>) =>
    upsertAppSetting(rdb, toSettingRow(target.accountId, target.appId, await answer));

  const message = computed(() => {
    const current = refusal.value;
    if (!current) return null;
    return current.kind === "other"
      ? failure.describe(current.cause)
      : t(`config.refused.${current.kind}`);
  });

  return {
    busy: change.isPending,
    refusal: readonly(refusal),
    message,
    forget: () => {
      refusal.value = null;
    },

    changeValue: (setting: AppSetting, value: ValueChange, confirm: string | null) =>
      run((target) =>
        store(
          target,
          appSettingsApi.changeValue(target.credentials, target.appId, setting.key, {
            ...value,
            revision: setting.revision,
            confirm,
          }),
        ),
      ),

    create: (setting: NewSetting) =>
      run((target) =>
        store(target, appSettingsApi.create(target.credentials, target.appId, setting)),
      ),

    edit: (setting: AppSetting, edit: Omit<SettingEdit, "revision">) =>
      run((target) =>
        store(
          target,
          appSettingsApi.edit(target.credentials, target.appId, setting.key, {
            ...edit,
            revision: setting.revision,
          }),
        ),
      ),

    remove: (setting: AppSetting, confirm: string | null) =>
      run(async (target) => {
        await appSettingsApi.remove(target.credentials, target.appId, setting.key, {
          revision: setting.revision,
          confirm,
        });
        await removeAppSetting(rdb, target.accountId, target.appId, setting.key);
      }),
  };
}

export type SettingWrites = ReturnType<typeof useSettingWrites>;
