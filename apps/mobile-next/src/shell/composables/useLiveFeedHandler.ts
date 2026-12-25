import { ApiError } from "@/shared/api/errors";
import { eventsApi, type ServerEvent } from "@/shared/api/events";
import { followEvents } from "@/shared/live/followEvents";
import { credentialsOf } from "@/shared/session/useSession";
import { appSync } from "@/shared/sync/appSync";
import { inboxSync } from "@/shared/sync/inboxSync";
import { coalesce } from "@/shared/utils/async/coalesce";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

const SYNC_GAP_MS = 1_000;

/** Named one by one, because a server older than the `types` filter sends every event. */
const MOVES_APP = new Set(["build", "channel", "artefact"]);

/**
 * Keeps the app in context up to date while Capuchoo is on screen: the server says the moment a CI
 * run starts, moves or ends, a channel changes or a notification arrives, and the matching sync
 * runs. Nothing is held open in the background or offline; coming back resumes from the last event
 * seen. A server without the feed leaves the app on its ordinary syncs.
 */
export function useLiveFeedHandler(): void {
  const workspace = useWorkspace();
  const visibility = useDocumentVisibility();
  const online = useOnline();
  const cursors = new Map<string, { value: string | null }>();

  function cursorOf(accountId: string, appId: string): { value: string | null } {
    const key = JSON.stringify([accountId, appId]);
    const cursor = cursors.get(key) ?? { value: null };
    cursors.set(key, cursor);
    return cursor;
  }

  function follow(accountId: string, appId: string, signal: AbortSignal): Promise<void> {
    const warn = (error: unknown) => console.warn("[live] a sync failed", appId, error);
    const syncApp = coalesce(() => appSync.run(accountId, appId), SYNC_GAP_MS, signal, warn);
    const syncInbox = coalesce(() => inboxSync.run(accountId), SYNC_GAP_MS, signal, warn);

    return followEvents({
      signal,
      cursor: cursorOf(accountId, appId),
      poll: async (after, waitSeconds) => {
        const credentials = credentialsOf(accountId);
        if (!credentials) throw new ApiError("signed out", 401);
        return eventsApi.poll({ ...credentials, signal }, appId, after, waitSeconds);
      },
      onReset: () => {
        syncApp();
        syncInbox();
      },
      onEvents: (events: readonly ServerEvent[]) => {
        if (events.some((event) => MOVES_APP.has(event.type))) syncApp();
        if (events.some((event) => event.type === "notification")) syncInbox();
      },
    });
  }

  watch(
    [
      () => workspace.app.value?.accountId ?? null,
      () => workspace.app.value?.id ?? null,
      () => visibility.value === "visible" && online.value,
    ],
    ([accountId, appId, listening], _, onCleanup) => {
      if (!accountId || !appId || !listening) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      follow(accountId, appId, controller.signal).catch((error: unknown) => {
        console.warn("[live] the feed ended", appId, error);
      });
    },
    { immediate: true },
  );
}
