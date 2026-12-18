import { readonly, shallowRef } from "vue";

export type AccountSyncHandler = (accountId: string) => Promise<void>;

export interface AccountSyncState {
  accountId: string | null;
  running: boolean;
  error: Error | null;
}

const state = shallowRef<AccountSyncState>({ accountId: null, running: false, error: null });
const inFlight = new Map<string, Promise<void>>();
let handler: AccountSyncHandler | null = null;

/**
 * The shell owns how an account is synced; modules only ask for it. Inverting it here keeps the
 * dependency direction - modules never import the shell - while a sign-in can still await the
 * first sync before it navigates.
 */
export function provideAccountSync(next: AccountSyncHandler): void {
  handler = next;
}

/** One sync per account at a time: a second request joins the one already running. */
export function syncAccount(accountId: string): Promise<void> {
  const running = inFlight.get(accountId);
  if (running) return running;
  if (!handler) return Promise.reject(new Error("no account sync is provided yet"));

  state.value = { accountId, running: true, error: null };
  const task = handler(accountId)
    .then(() => {
      state.value = { accountId, running: false, error: null };
    })
    .catch((error: unknown) => {
      const failure = error instanceof Error ? error : new Error(String(error));
      state.value = { accountId, running: false, error: failure };
      throw failure;
    })
    .finally(() => inFlight.delete(accountId));
  inFlight.set(accountId, task);
  return task;
}

export const accountSyncState = readonly(state);
