import { readonly, shallowRef } from "vue";

export interface SelfUpdateOffer {
  /** A web bundle is applied by a restart; a native version is installed from Capuchoo's builds. */
  kind: "bundle" | "native";
  version: string;
  required: boolean;
}

/** `unreachable`: the check got no answer. `refused`: the server or the update itself said no. */
export interface SelfUpdateProblem {
  kind: "unreachable" | "refused";
  detail: string;
}

export interface SelfUpdateStatus {
  /** False on the web and in a build with no update server: there is nothing to check. */
  supported: boolean;
  /** The version running now: the web bundle applied last, else the one the app came with. */
  version: string;
  /** The installed build it runs on. */
  native: { version: string; code: number } | null;
  /** The channel the server last answered for. */
  channel: string | null;
  checking: boolean;
  applying: boolean;
  checkedAt: number | null;
  offer: SelfUpdateOffer | null;
  problem: SelfUpdateProblem | null;
}

export interface SelfUpdateActions {
  check: () => Promise<void>;
  /** Restarts into the offered bundle, or opens the builds the offered version is installed from. */
  apply: () => Promise<void>;
}

const status = shallowRef<SelfUpdateStatus>({
  supported: false,
  version: __APP_VERSION__,
  native: null,
  channel: null,
  checking: false,
  applying: false,
  checkedAt: null,
  offer: null,
  problem: null,
});
let actions: SelfUpdateActions | null = null;

/**
 * Capuchoo's own updates, as any screen may show and ask for them. The shell owns the updater and
 * reports here what it knows; a screen reads the status and asks, and never imports the updater.
 */
export const selfUpdate = {
  status: readonly(status),
  check: async (): Promise<void> => actions?.check(),
  apply: async (): Promise<void> => actions?.apply(),
};

export function provideSelfUpdate(next: SelfUpdateActions): void {
  actions = next;
}

export function reportSelfUpdate(patch: Partial<SelfUpdateStatus>): void {
  status.value = { ...status.value, ...patch };
}
