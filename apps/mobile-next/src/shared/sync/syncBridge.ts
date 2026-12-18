import { readonly, shallowRef, type DeepReadonly, type Ref } from "vue";

export interface SyncState {
  key: string | null;
  running: boolean;
  error: Error | null;
}

export interface SyncBridge {
  provide: (handler: (key: string) => Promise<void>) => void;
  /** One run per key at a time: a second request joins the one already running. */
  run: (key: string) => Promise<void>;
  state: Readonly<Ref<DeepReadonly<SyncState>>>;
}

/**
 * The shell owns how something is synced; modules only ask for it. Inverting it here keeps the
 * dependency direction - modules never import the shell - while a caller can still await the run.
 */
export function createSyncBridge(name: string): SyncBridge {
  const state = shallowRef<SyncState>({ key: null, running: false, error: null });
  const inFlight = new Map<string, Promise<void>>();
  let handler: ((key: string) => Promise<void>) | null = null;

  function run(key: string): Promise<void> {
    const running = inFlight.get(key);
    if (running) return running;
    if (!handler) return Promise.reject(new Error(`no ${name} sync is provided yet`));

    state.value = { key, running: true, error: null };
    const task = handler(key)
      .then(() => {
        state.value = { key, running: false, error: null };
      })
      .catch((error: unknown) => {
        const failure = error instanceof Error ? error : new Error(String(error));
        state.value = { key, running: false, error: failure };
        throw failure;
      })
      .finally(() => inFlight.delete(key));
    inFlight.set(key, task);
    return task;
  }

  return {
    provide: (next) => {
      handler = next;
    },
    run,
    state: readonly(state),
  };
}
