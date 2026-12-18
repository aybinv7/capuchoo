import {
  findBundle,
  findChannel,
  findNative,
  listChannelEvents,
  saveChannelEvents,
  type Bundle,
  type Channel,
  type ChannelEvent,
  type NativeBuild,
} from "@/domains/catalog/catalog.repository";
import { toChannelEvents } from "@/domains/catalog/catalog.mappers";
import { catalogApi } from "@/shared/api/catalog";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import type { Artefact } from "./useDelivery";

export interface ChannelView {
  channel: Channel;
  native: NativeBuild | null;
  bundle: Bundle | null;
  events: ChannelEvent[];
}

/**
 * A channel's page: the channel, what it serves now, and its delivery history. History is fetched
 * when the page opens (and on pull) rather than with every app sync, because only this page reads
 * it and it can be long. Reads `channel`, `native_build`, `bundle` and `channel_event`.
 */
export function useChannelDetail(channelId: string) {
  const { app } = useWorkspace();
  const failure = useApiFailure();
  const historyError = ref<string | null>(null);
  const historyLoading = ref(false);

  const query = useReactiveQuery(
    async (): Promise<ChannelView | null> => {
      const current = app.value;
      if (!current) return null;
      const db = getDatabase().db;
      const channel = await findChannel(db, current.accountId, channelId);
      if (!channel) return null;
      const [native, bundle, events] = await Promise.all([
        channel.current_native_id
          ? findNative(db, current.accountId, channel.current_native_id)
          : null,
        channel.current_bundle_id
          ? findBundle(db, current.accountId, channel.current_bundle_id)
          : null,
        listChannelEvents(db, current.accountId, channelId),
      ]);
      return { channel, native, bundle, events };
    },
    {
      tables: ["channel", "native_build", "bundle", "channel_event"],
      queryKey: () => ["releases:channel", app.value?.accountId, channelId],
      debounce: 50,
    },
  );

  async function loadHistory(): Promise<void> {
    const current = app.value;
    const credentials = current ? credentialsOf(current.accountId) : null;
    if (!current || !credentials || historyLoading.value) return;
    historyLoading.value = true;
    historyError.value = null;
    try {
      const rows = await catalogApi.history(credentials, channelId, 100);
      await saveChannelEvents(
        rdb,
        current.accountId,
        channelId,
        toChannelEvents(current.accountId, channelId, rows),
      );
    } catch (error) {
      historyError.value = failure.describe(error);
    } finally {
      historyLoading.value = false;
    }
  }

  /** The last version this channel served before the current one, from its history: the rollback target. */
  const previous = computed(() => {
    const view = query.data.value;
    if (!view) return null;
    const current = new Set(
      [view.channel.current_native_id, view.channel.current_bundle_id].filter(Boolean),
    );
    const event = view.events.find(
      (row) =>
        row.to_id !== null &&
        !current.has(row.to_id) &&
        (row.action.endsWith("_native") || row.action.endsWith("_bundle")),
    );
    if (!event?.to_id) return null;
    return {
      id: event.to_id,
      kind: event.action.endsWith("_native") ? "native" : "bundle",
    } as const;
  });

  /** The previous artefact's row, if this phone still has it; a rollback needs the row itself. */
  async function previousArtefact(): Promise<Artefact | null> {
    const current = app.value;
    const target = previous.value;
    if (!current || !target) return null;
    const db = getDatabase().db;
    if (target.kind === "native") {
      const row = await findNative(db, current.accountId, target.id);
      return row ? { kind: "native", row } : null;
    }
    const row = await findBundle(db, current.accountId, target.id);
    return row ? { kind: "bundle", row } : null;
  }

  return {
    app,
    previousArtefact,
    view: computed(() => query.data.value ?? null),
    loading: query.loading,
    previous,
    historyLoading,
    historyError,
    loadHistory,
  };
}
