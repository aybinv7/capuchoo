import { usePageVisibility } from "@cavulsqa/reactive-vue/framework7";
import { useQuery } from "@tanstack/vue-query";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";

export interface ServerFetchOptions<T> {
  /** The fetch's identity, built from everything `run` reads; null while there is nothing to fetch. */
  key: MaybeRefOrGetter<readonly unknown[] | null>;
  /**
   * Fetches and writes the rows to SQLite through `rdb`. What it returns is kept beside the fetch
   * as `data`, for the odd fact that is not a row - a server's total count.
   */
  run: (signal: AbortSignal) => Promise<T>;
  staleTime?: number;
  /** Polls while it returns a number of milliseconds, and only while the page is in view. */
  pollEvery?: MaybeRefOrGetter<number | false>;
}

const IDLE = ["server-fetch", "idle"] as const;

/**
 * A screen's fetch into SQLite, scheduled by the query client: it runs when the page opens and its
 * key is stale, again when the key changes, when the phone returns to the foreground or to the
 * network, and on pull-to-refresh. It never runs for a page Framework7 keeps mounted out of view.
 * Two mounted pages with one key share one fetch. What the screen shows still comes from its
 * reactive query; this says only whether a fetch is under way and why the last one failed, so an
 * offline visit shows the rows it kept and says so.
 */
export function useServerFetch<T = void>(options: ServerFetchOptions<T>) {
  const visible = usePageVisibility();
  const failure = useApiFailure();
  const key = computed(() => toValue(options.key));

  const query = useQuery<{ value: T }>({
    queryKey: computed(() => key.value ?? IDLE),
    queryFn: async ({ signal }) => ({ value: await options.run(signal) }),
    enabled: () => key.value !== null && visible.value,
    staleTime: options.staleTime,
    refetchInterval: () => (visible.value ? (toValue(options.pollEvery) ?? false) : false),
  });

  return {
    data: computed(() => (key.value !== null ? query.data.value?.value : undefined)),
    loading: computed(() => key.value !== null && query.isFetching.value),
    error: computed(() =>
      key.value !== null && query.error.value ? failure.describe(query.error.value) : null,
    ),
    refresh: async (): Promise<void> => {
      if (key.value !== null) await query.refetch();
    },
  };
}
