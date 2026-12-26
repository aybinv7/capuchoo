import { useMutation } from "@tanstack/vue-query";
import { applyChannelPointers } from "@/domains/catalog/catalog.repository";
import type { Credentials } from "@/shared/api/http";
import type { ServerChannel } from "@/shared/api/types";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { rdb } from "@/shared/database";
import { queryClient } from "@/shared/query/queryClient";
import { credentialsOf } from "@/shared/session/useSession";
import { appSync } from "@/shared/sync/appSync";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

export interface ChannelChange {
  channelId: string;
  send: (credentials: Credentials) => Promise<ServerChannel>;
}

/** `problem` is null when nothing was sent: no app in context, or a change already under way. */
export type ChangeOutcome = { done: true } | { done: false; problem: string | null };

/**
 * Sends one change to a channel at a time. The server's answer is written at once - the channel's
 * new pointers - so every screen moves before the next sync; then the app's sync is marked stale
 * and runs again to settle the rest, after a failure too: a refusal can mean the channel moved, and
 * a timeout may hide a change that was made.
 */
export function useChannelChange() {
  const { t } = useI18n();
  const { app } = useWorkspace();
  const haptics = useHaptics();
  const failure = useApiFailure();

  const change = useMutation({
    mutationFn: async ({
      accountId,
      send,
    }: ChannelChange & { accountId: string; appId: string }) => {
      const credentials = credentialsOf(accountId);
      if (!credentials) throw new Error(t("api.unauthorized"));
      const response = await send(credentials);
      await applyChannelPointers(rdb, accountId, {
        id: response.id,
        paused: response.paused ? 1 : 0,
        current_native_id: response.current_native_id ?? null,
        current_bundle_id: response.current_bundle_id ?? null,
        updated_at: response.updated_at ?? new Date().toISOString(),
      });
    },
    onSuccess: () => haptics.confirm(),
    onSettled: (_data, _error, { accountId, appId }) => {
      void queryClient.invalidateQueries({ queryKey: appSync.key(accountId, appId) });
    },
  });

  /** The channel being changed, or null. */
  const busy = computed(() =>
    change.isPending.value ? (change.variables.value?.channelId ?? null) : null,
  );

  async function run(request: ChannelChange): Promise<ChangeOutcome> {
    const current = app.value;
    if (!current || change.isPending.value) return { done: false, problem: null };
    try {
      await change.mutateAsync({ ...request, accountId: current.accountId, appId: current.id });
      return { done: true };
    } catch (error) {
      return { done: false, problem: failure.describe(error) };
    }
  }

  return { busy, run };
}
