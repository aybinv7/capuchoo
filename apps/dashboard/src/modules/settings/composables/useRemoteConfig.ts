import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { toValue, type MaybeRefOrGetter } from "vue";
import { queryKeys } from "@/shared/api/query-keys";
import { notifyError } from "@/shared/lib/notify";
import { deleteConfig, saveConfig } from "../services/app-settings.service";
import type { ConfigInput } from "../types/settings.types";

/** Changes to the entries that have no type: `all`, overridden per environment, then per channel. */
export function useRemoteConfig(appId: MaybeRefOrGetter<string>) {
  const client = useQueryClient();
  const id = () => toValue(appId);
  const onSuccess = () => client.invalidateQueries({ queryKey: queryKeys.remoteSettings(id()) });

  return {
    save: useMutation({
      mutationFn: (input: ConfigInput) => saveConfig(id(), input),
      onSuccess,
    }),
    remove: useMutation({
      mutationFn: (configId: string) => deleteConfig(id(), configId),
      onSuccess,
      onError: notifyError,
    }),
  };
}
