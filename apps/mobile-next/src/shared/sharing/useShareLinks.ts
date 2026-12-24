import { useMutation } from "@tanstack/vue-query";
import {
  addShareLink,
  listShareLinks,
  removeShareLink,
  saveShareLinks,
  toShareLink,
  type ShareLink,
} from "@/domains/sharing/sharing.repository";
import type { ShareLinkRequest } from "@/shared/api/shareLinks";
import { shareLinksApi } from "@/shared/api/shareLinks";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { useServerFetch } from "@/shared/query/useServerFetch";
import { credentialsOf } from "@/shared/session/useSession";

export interface ShareScope {
  accountId: string;
  appId: string;
}

/**
 * An app's active links: read from SQLite, synced when a screen that shows them opens, and written
 * from the server's answer when one is made or turned off. A link that expires while the screen is
 * open leaves the list by itself. `scope` is null while there is nothing to list, or for a role the
 * server would refuse; `syncing` holds the fetch back while the screen is closed. Reads `share_link`.
 */
export function useShareLinks(
  scope: MaybeRefOrGetter<ShareScope | null>,
  syncing: MaybeRefOrGetter<boolean> = true,
) {
  const { t } = useI18n();
  const dialog = useDialog();
  const snackbar = useSnackbar();
  const haptics = useHaptics();
  const failure = useApiFailure();
  const now = useNow({ interval: 30_000 });

  const query = useReactiveQuery(
    async () => {
      const current = toValue(scope);
      if (!current) return [];
      return listShareLinks(getDatabase().db, current.accountId, current.appId);
    },
    {
      tables: ["share_link"],
      queryKey: () => ["share:links", toValue(scope)?.accountId, toValue(scope)?.appId],
    },
  );

  const links = computed(() =>
    (query.data.value ?? []).filter((link) => Date.parse(link.expires_at) > now.value.getTime()),
  );

  function authorized() {
    const current = toValue(scope);
    const credentials = current ? credentialsOf(current.accountId) : null;
    if (!current || !credentials) throw new Error(t("api.unauthorized"));
    return { ...current, credentials };
  }

  const fetch = useServerFetch({
    key: () => {
      const current = toValue(syncing) ? toValue(scope) : null;
      return current ? ["share:links", current.accountId, current.appId] : null;
    },
    run: async (signal) => {
      const { accountId, appId, credentials } = authorized();
      const { links: rows } = await shareLinksApi.list({ ...credentials, signal }, appId);
      await saveShareLinks(
        rdb,
        accountId,
        appId,
        rows.map((row) => toShareLink(accountId, appId, row)),
      );
    },
  });

  function explain(cause: unknown): void {
    void snackbar.show({ message: failure.describe(cause) });
  }

  const creation = useMutation({
    mutationFn: async (body: ShareLinkRequest): Promise<ShareLink> => {
      const { accountId, appId, credentials } = authorized();
      const row = toShareLink(
        accountId,
        appId,
        await shareLinksApi.create(credentials, appId, body),
      );
      await addShareLink(rdb, row);
      return row;
    },
    onSuccess: () => haptics.confirm(),
    onError: explain,
  });

  const ending = useMutation({
    mutationFn: async (link: ShareLink) => {
      const { accountId, appId, credentials } = authorized();
      await shareLinksApi.turnOff(credentials, appId, link.id);
      await removeShareLink(rdb, accountId, link.id);
    },
    onSuccess: () => {
      haptics.confirm();
      void snackbar.show({ message: t("share.off.done") });
    },
    onError: explain,
  });

  /** Makes a link; null when it was refused, which has been explained by then. */
  function create(body: ShareLinkRequest): Promise<ShareLink | null> {
    if (creation.isPending.value) return Promise.resolve(null);
    return creation.mutateAsync(body).catch(() => null);
  }

  async function turnOff(link: ShareLink): Promise<void> {
    if (ending.isPending.value) return;
    const confirmed = await dialog.confirm({
      headline: t("share.off.headline"),
      text: t("share.off.text"),
      confirmLabel: t("share.off.confirm"),
      dismissLabel: t("share.cancel"),
      destructive: true,
    });
    if (confirmed) await ending.mutateAsync(link).catch(() => undefined);
  }

  return {
    links,
    loaded: computed(() => query.data.value !== null),
    loading: fetch.loading,
    error: fetch.error,
    refresh: fetch.refresh,
    creating: creation.isPending,
    turningOff: computed(() =>
      ending.isPending.value ? (ending.variables.value?.id ?? null) : null,
    ),
    create,
    turnOff,
  };
}
