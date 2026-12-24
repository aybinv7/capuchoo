import { ApiError } from "@/shared/api/errors";
import { useAccess } from "@/shared/access/useAccess";

/**
 * One sentence for any failure a server call can end in. A 403 while a role override holds names
 * the real role: the override is a free switch, and without this every refusal it causes would read
 * as a broken app.
 */
export function useApiFailure() {
  const { t } = useI18n();
  const access = useAccess();

  function describe(error: unknown): string {
    if (!(error instanceof ApiError))
      return error instanceof Error ? error.message : t("api.unknown");
    switch (error.failure) {
      case "offline":
        return t("api.offline");
      case "timeout":
        return t("api.timeout");
      case "unauthorized":
        return t("api.unauthorized");
      case "forbidden":
        return access.overridden.value
          ? t("api.forbiddenOverride", {
              role: t(`roles.${access.serverRole.value ?? "viewer"}`),
            })
          : t("api.forbidden");
      case "not_found":
        return t(error.unsupported ? "api.notSupported" : "api.notFound");
      case "conflict":
        return error.message;
      case "server":
        return error.status === 429 ? t("api.rateLimited") : error.message;
    }
  }

  return { describe };
}
