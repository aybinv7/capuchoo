import { toActivity } from "@/domains/fleet/fleet.mappers";
import { countActivity, listActivity, saveActivity } from "@/domains/fleet/fleet.repository";
import { fleetApi } from "@/shared/api/fleet";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { useFleetFetch } from "./useFleetFetch";

export const ACTIVITY_FILTERS = ["all", "delivered", "failed", "check"] as const;
export type ActivityFilter = (typeof ACTIVITY_FILTERS)[number];

const PAGE = 100;

export function isActivityFilter(value: unknown): value is ActivityFilter {
  return ACTIVITY_FILTERS.includes(value as ActivityFilter);
}

/**
 * What the app's devices did lately - installs, failures, checks - newest first. One kind is asked
 * of the server on its own: among the last 100 events of a busy app there may be no failure at all.
 * The counts are of the events the phone holds. Reads `device_event`.
 */
export function useActivityFeed(initial: ActivityFilter = "all") {
  const { app } = useWorkspace();
  const filter = ref<ActivityFilter>(initial);
  const category = computed(() => (filter.value === "all" ? null : filter.value));

  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      if (!current) return null;
      const db = getDatabase().db;
      const [events, counts] = await Promise.all([
        listActivity(db, current.accountId, current.id, category.value, PAGE),
        countActivity(db, current.accountId, current.id),
      ]);
      return { events, counts };
    },
    {
      tables: ["device_event"],
      queryKey: () => ["devices:activity", app.value?.accountId, app.value?.id, filter.value],
      debounce: 50,
    },
  );

  const fetch = useFleetFetch(
    () => ["activity", filter.value],
    async ({ accountId, appId, credentials }) => {
      const asked = category.value;
      const page = await fleetApi.activity(credentials, appId, { limit: PAGE, category: asked });
      await saveActivity(rdb, accountId, appId, toActivity(accountId, appId, page.events ?? []), {
        category: asked,
        complete: !page.next,
      });
    },
  );

  return {
    filter,
    counts: computed(() => query.data.value?.counts ?? {}),
    events: computed(() => query.data.value?.events ?? []),
    loaded: computed(() => query.data.value !== null && query.data.value !== undefined),
    loading: fetch.loading,
    error: fetch.error,
    refresh: fetch.refresh,
  };
}
