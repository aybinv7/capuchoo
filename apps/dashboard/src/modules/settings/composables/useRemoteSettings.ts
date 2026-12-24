import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, toValue, type MaybeRefOrGetter } from "vue";
import { isApiError } from "@/shared/api/errors";
import { queryKeys } from "@/shared/api/query-keys";
import {
  changeSettingValue,
  createSetting,
  deleteSetting,
  editSetting,
  fetchSettings,
} from "../services/remote-settings.service";
import type {
  NewSetting,
  SettingEdit,
  SettingRemoval,
  SettingValueChange,
} from "../types/remote-settings.types";

/**
 * An app's typed remote settings and every way to change one. A refusal because something moved in
 * the meantime reads the list and the channels again, so the next attempt starts from what is true.
 */
export function useRemoteSettings(appId: MaybeRefOrGetter<string>) {
  const client = useQueryClient();
  const id = () => toValue(appId);

  const list = useQuery({
    queryKey: computed(() => queryKeys.remoteSettings(id())),
    queryFn: ({ signal }) => fetchSettings(id(), signal),
    enabled: computed(() => Boolean(id())),
  });

  const readAgain = () =>
    client.invalidateQueries({ queryKey: queryKeys.remoteSettings(id()), exact: false });

  const outcome = {
    onSuccess: readAgain,
    onError: (error: unknown) => {
      if (!isApiError(error) || error.status !== 409) return;
      void readAgain();
      void client.invalidateQueries({ queryKey: queryKeys.catalog(id()) });
    },
  };

  return {
    list,
    settings: computed(() => list.data.value?.settings ?? []),
    untyped: computed(() => list.data.value?.untyped ?? []),
    readAgain,
    create: useMutation({
      mutationFn: (setting: NewSetting) => createSetting(id(), setting),
      ...outcome,
    }),
    edit: useMutation({ mutationFn: (edit: SettingEdit) => editSetting(id(), edit), ...outcome }),
    changeValue: useMutation({
      mutationFn: (change: SettingValueChange) => changeSettingValue(id(), change),
      ...outcome,
    }),
    remove: useMutation({
      mutationFn: (removal: SettingRemoval) => deleteSetting(id(), removal),
      ...outcome,
    }),
  };
}

export type RemoteSettingsApi = ReturnType<typeof useRemoteSettings>;
