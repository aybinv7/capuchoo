import { readonly, shallowRef } from "vue";
import type { SelfUpdateOffer } from "./offer";

export type { SelfUpdateOffer } from "./offer";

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
  /** A web bundle is downloading and will restart the app; `progress` is how far, 0 to 1. */
  applying: boolean;
  progress: number;
  checkedAt: number | null;
  offer: SelfUpdateOffer | null;
  problem: SelfUpdateProblem | null;
}

export interface SelfUpdateActions {
  check: () => Promise<void>;
  /** Fetches the offered web bundle, unless the phone already has it, and restarts into it. */
  restart: () => Promise<void>;
  /** A fresh link to the APK of an own version, by its artefact id in the download queue. */
  link: (artefactId: string) => Promise<string>;
}

const status = shallowRef<SelfUpdateStatus>({
  supported: false,
  version: __APP_VERSION__,
  native: null,
  channel: null,
  checking: false,
  applying: false,
  progress: 0,
  checkedAt: null,
  offer: null,
  problem: null,
});
const open = shallowRef(false);
let actions: SelfUpdateActions | null = null;

/**
 * Capuchoo's own updates, as any screen may show and ask for them. The shell owns the updater and
 * the one sheet an update is downloaded and installed from; a screen reads the status and opens
 * the sheet, and never imports the updater.
 */
export const selfUpdate = {
  status: readonly(status),
  open: readonly(open),
  show: (): void => {
    open.value = true;
  },
  close: (): void => {
    open.value = false;
  },
  check: async (): Promise<void> => actions?.check(),
  restart: async (): Promise<void> => actions?.restart(),
  link: async (artefactId: string): Promise<string> => {
    if (!actions) throw new Error("this build has no update server");
    return actions.link(artefactId);
  },
};

export function provideSelfUpdate(next: SelfUpdateActions): void {
  actions = next;
}

export function reportSelfUpdate(patch: Partial<SelfUpdateStatus>): void {
  status.value = { ...status.value, ...patch };
}
