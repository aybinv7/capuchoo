import { useMutation } from "@tanstack/vue-query";
import { upsertAccount } from "@/domains/accounts/accounts.repository";
import { authApi } from "@/shared/api/auth";
import { endpointHost, normalizeEndpoint } from "@/shared/api/endpoint";
import { ApiError } from "@/shared/api/errors";
import { rdb } from "@/shared/database";
import { useSession } from "@/shared/session/useSession";
import { accountIdOf } from "@/shared/session/vault";
import { accountSync } from "@/shared/sync/accountSync";

export interface SignInPrefill {
  endpoint?: string;
  email?: string;
}

type EndpointProblem = "empty" | "insecure" | "invalid";

function checkEndpoint(value: string): { endpoint: string } | { problem: EndpointProblem } {
  try {
    return { endpoint: normalizeEndpoint(value) };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    if (reason === "empty") return { problem: "empty" };
    if (reason === "insecure") return { problem: "insecure" };
    return { problem: "invalid" };
  }
}

/**
 * Adds a server, or signs in again to one whose token was refused. Known servers are offered as
 * chips, so the address is typed once per phone, not once per sign-in. The account lands in the
 * vault and becomes the context only after its first sync has written what it reaches; a sync that
 * fails after a good sign-in still keeps the account, and the drawer retries it.
 */
export function useSignIn(prefill: SignInPrefill) {
  const { t } = useI18n();
  const session = useSession();

  const endpoint = ref(prefill.endpoint ?? import.meta.env.VITE_DEFAULT_ENDPOINT ?? "");
  const email = ref(prefill.email ?? "");
  const password = ref("");
  const error = ref<string | null>(null);
  const touched = ref(false);

  const knownServers = computed(() => [
    ...new Set(session.accounts.value.map((account) => account.endpoint)),
  ]);

  const endpointCheck = computed(() => checkEndpoint(endpoint.value));
  const endpointError = computed(() => {
    if (!touched.value || "endpoint" in endpointCheck.value) return undefined;
    return t(`signIn.endpoint.${endpointCheck.value.problem}`);
  });

  const signIn = useMutation({
    mutationFn: async (server: string) => {
      const response = await authApi.login(server, email.value.trim(), password.value);
      const id = accountIdOf(server, response.user.id);
      await upsertAccount(
        rdb,
        { id, endpoint: server, userId: response.user.id, email: response.user.email },
        new Date().toISOString(),
      );
      await session.remember({
        id,
        endpoint: server,
        userId: response.user.id,
        email: response.user.email,
        token: response.token,
        expiresAt: response.expires_at,
      });
      password.value = "";
      await accountSync.run(id).catch((failure: unknown) => {
        console.warn("[sign-in] first sync failed; the drawer will retry", failure);
      });
    },
  });
  const busy = signIn.isPending;

  const canSubmit = computed(
    () =>
      !busy.value &&
      "endpoint" in endpointCheck.value &&
      /\S+@\S+/.test(email.value) &&
      password.value.length > 0,
  );

  function describe(failure: unknown, server: string): string {
    if (failure instanceof ApiError) {
      if (failure.failure === "offline") return t("signIn.errors.offline", { server });
      if (failure.failure === "timeout") return t("api.timeout");
      if (failure.status === 401) return t("signIn.errors.credentials");
      if (failure.status === 429) return t("signIn.errors.rateLimited");
      return failure.message;
    }
    return failure instanceof Error ? failure.message : String(failure);
  }

  async function submit(): Promise<boolean> {
    touched.value = true;
    const check = endpointCheck.value;
    if (!("endpoint" in check) || !canSubmit.value) return false;
    const server = check.endpoint;

    error.value = null;
    try {
      await signIn.mutateAsync(server);
      return true;
    } catch (failure) {
      error.value = describe(failure, endpointHost(server));
      return false;
    }
  }

  return {
    endpoint,
    email,
    password,
    busy,
    error,
    knownServers,
    endpointError,
    canSubmit,
    touch: () => {
      touched.value = true;
    },
    submit,
  };
}
