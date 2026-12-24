import { useQuery } from "@tanstack/vue-query";
import { computed, toValue, type MaybeRefOrGetter } from "vue";
import { queryKeys } from "@/shared/api/query-keys";
import { fetchSettingHistory } from "../services/remote-settings.service";

/** Who changed one setting, from what to what, newest first. */
export function useSettingHistory(
  appId: MaybeRefOrGetter<string>,
  key: MaybeRefOrGetter<string | null>,
) {
  return useQuery({
    queryKey: computed(() => queryKeys.settingHistory(toValue(appId), toValue(key) ?? "")),
    queryFn: ({ signal }) => fetchSettingHistory(toValue(appId), toValue(key) ?? "", signal),
    enabled: computed(() => Boolean(toValue(appId) && toValue(key))),
  });
}
