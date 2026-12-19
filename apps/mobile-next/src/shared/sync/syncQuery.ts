import { useQuery, type QueryFunctionContext } from "@tanstack/vue-query";
import { queryClient } from "@/shared/query/queryClient";

export interface SyncControl {
  /** This sync, for these arguments, is fetching right now. */
  syncing: Readonly<Ref<boolean>>;
  /** Why its last run failed, until one succeeds. */
  error: Readonly<Ref<Error | null>>;
  /** Runs it now, joining a run already under way; rejects with the failure. */
  refresh: () => Promise<void>;
}

export interface SyncQuery<A extends readonly string[]> {
  key: (...args: A) => readonly unknown[];
  /** Installs how this sync runs. The shell calls it once, before anything asks for a run. */
  provide: (handler: (args: A, signal: AbortSignal) => Promise<void>) => void;
  /** Runs it now for `args`, whether or not it is stale. */
  run: (...args: A) => Promise<void>;
  /**
   * Watches the sync for `args` (null: none). With `drive`, this observer also runs it - on first
   * use, when `args` change, and when stale on return to the foreground or to the network; the
   * shell drives, a screen only watches.
   */
  use: (args: MaybeRefOrGetter<A | null>, options?: { drive?: boolean }) => SyncControl;
  /** The arguments of every run of this sync under way now, for a list that marks each. */
  useRunning: () => Readonly<Ref<readonly A[]>>;
}

const IDLE = "idle";

/**
 * A sync of server state into SQLite, run by the query client. The shell owns how each sync runs -
 * it registers the handler as the query function for the sync's key prefix - and screens only ask
 * for runs by key, so modules never import the shell. What the query holds is the time of its last
 * success: the rows themselves are in SQLite, where every screen reads them.
 */
export function createSyncQuery<A extends readonly string[]>(
  name: string,
  staleTime: number,
): SyncQuery<A> {
  const root = ["sync", name] as const;
  const key = (...args: A): readonly unknown[] => [...root, ...args];

  function provide(handler: (args: A, signal: AbortSignal) => Promise<void>): void {
    queryClient.setQueryDefaults(root, {
      staleTime,
      queryFn: async ({ queryKey, signal }: QueryFunctionContext) => {
        await handler(queryKey.slice(root.length) as unknown as A, signal);
        return Date.now();
      },
    });
  }

  async function run(...args: A): Promise<void> {
    await queryClient.fetchQuery({ queryKey: key(...args), staleTime: 0 });
  }

  function use(args: MaybeRefOrGetter<A | null>, options: { drive?: boolean } = {}): SyncControl {
    const current = computed(() => toValue(args));
    const query = useQuery<number>({
      queryKey: computed(() => (current.value ? key(...current.value) : [...root, IDLE])),
      enabled: () => options.drive === true && current.value !== null,
    });
    return {
      syncing: computed(() => current.value !== null && query.isFetching.value),
      error: computed(() => (current.value ? query.error.value : null)),
      refresh: () => (current.value ? run(...current.value) : Promise.resolve()),
    };
  }

  function useRunning(): Readonly<Ref<readonly A[]>> {
    const cache = queryClient.getQueryCache();
    const running = shallowRef<readonly A[]>([]);
    let signature = "";
    const collect = () => {
      const found = cache
        .findAll({ queryKey: root, fetchStatus: "fetching" })
        .map((query) => query.queryKey.slice(root.length) as unknown as A)
        .filter((args) => args[0] !== IDLE);
      const next = JSON.stringify(found);
      if (next === signature) return;
      signature = next;
      running.value = found;
    };
    collect();
    onScopeDispose(cache.subscribe(collect));
    return running;
  }

  return { key, provide, run, use, useRunning };
}
