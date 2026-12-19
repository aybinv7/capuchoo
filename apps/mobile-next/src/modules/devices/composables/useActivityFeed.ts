import { toActivity } from "@/domains/fleet/fleet.mappers";
import { listActivity, saveActivity } from "@/domains/fleet/fleet.repository";
import { fleetApi } from "@/shared/api/fleet";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { useFleetFetch } from "./useFleetFetch";

export type ActivityFilter = "all" | "delivered" | "failed" | "check";

/**
 * What the app's devices did lately - installs, failures, checks - newest first, filtered on the
 * phone over the last 100 events the server sent. Reads `device_event`.
 */
export function useActivityFeed() {
  const { app } = useWorkspace();
  const filter = ref<ActivityFilter>("all");

  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      if (!current) return [];
      return listActivity(getDatabase().db, current.accountId, current.id);
    },
    {
      tables: ["device_event"],
      queryKey: () => ["devices:activity", app.value?.accountId, app.value?.id],
      debounce: 50,
    },
  );

  const fetch = useFleetFetch(["activity"], async ({ accountId, appId, credentials }) => {
    const page = await fleetApi.activity(credentials, appId);
    await saveActivity(rdb, accountId, appId, toActivity(accountId, appId, page.events ?? []));
  });

  const all = computed(() => query.data.value ?? []);
  const counts = computed(() => {
    const result: Record<ActivityFilter, number> = { all: 0, delivered: 0, failed: 0, check: 0 };
    for (const event of all.value) {
      result.all += 1;
      if (event.category in result) result[event.category as ActivityFilter] += 1;
    }
    return result;
  });

  return {
    filter,
    counts,
    events: computed(() =>
      filter.value === "all" ? all.value : all.value.filter((e) => e.category === filter.value),
    ),
    loaded: computed(() => query.data.value !== null && query.data.value !== undefined),
    loading: fetch.loading,
    error: fetch.error,
    refresh: fetch.refresh,
  };
}
