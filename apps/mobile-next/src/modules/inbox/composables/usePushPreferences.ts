import { useMutation, useQuery } from "@tanstack/vue-query";
import { ApiError } from "@/shared/api/errors";
import { meApi } from "@/shared/api/me";
import type { NotificationPreferences } from "@/shared/api/types";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { queryClient } from "@/shared/query/queryClient";
import { credentialsOf, useSession } from "@/shared/session/useSession";

interface PreferenceChange {
  kind: string;
  push: boolean;
}

const ROOT = "inbox:push-preferences";

function signedIn(accountId: string) {
  const credentials = credentialsOf(accountId);
  if (!credentials) throw new ApiError("signed out", 401);
  return credentials;
}

/**
 * Which kinds this account pushes to the phone. Not a SQLite table: it is per server, small, only
 * this page reads it, and it is read afresh each time the page opens - so the query's own answer
 * is what the page shows. A switch flips at once and flips back if the server refuses.
 */
export function usePushPreferences() {
  const session = useSession();
  const snackbar = useSnackbar();
  const failure = useApiFailure();

  const key = computed(() => [ROOT, session.accountId.value ?? "none"] as const);

  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) =>
      meApi.preferences({ ...signedIn(session.accountId.value ?? ""), signal }),
    enabled: () => session.accountId.value !== null,
    staleTime: 0,
  });

  const change = useMutation({
    mutationFn: ({ kind, push }: PreferenceChange) =>
      meApi.setPreference(signedIn(session.accountId.value ?? ""), kind, push),
    onMutate: async ({ kind, push }) => {
      const at = key.value;
      await queryClient.cancelQueries({ queryKey: at });
      const before = queryClient.getQueryData<NotificationPreferences>(at);
      if (before)
        queryClient.setQueryData<NotificationPreferences>(at, {
          ...before,
          kinds: before.kinds.map((row) => (row.kind === kind ? { ...row, push } : row)),
        });
      return { at, before };
    },
    onError: (cause, _, context) => {
      if (context?.before) queryClient.setQueryData(context.at, context.before);
      void snackbar.show({ message: failure.describe(cause) });
    },
  });

  return {
    preferences: computed(() => query.data.value ?? null),
    error: computed(() => (query.error.value ? failure.describe(query.error.value) : null)),
    loading: query.isFetching,
    set: (kind: string, push: boolean) => change.mutate({ kind, push }),
    reload: () => void query.refetch(),
  };
}
