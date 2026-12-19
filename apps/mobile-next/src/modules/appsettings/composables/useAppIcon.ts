import { useMutation } from "@tanstack/vue-query";
import { setAppIcon } from "@/domains/accounts/accounts.repository";
import { useAccess } from "@/shared/access/useAccess";
import { appIconApi } from "@/shared/api/appIcon";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { rdb } from "@/shared/database";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { squareIcon, type SquareIcon } from "../utils/squareIcon";

/**
 * The app's icon, changed from the phone by an admin: a picked image is squared and shown as it
 * will look before anything is sent, then uploaded; removing asks first. The app row takes the
 * server's new URL, so the drawer and every screen showing the icon follow at once.
 */
export function useAppIcon() {
  const { app } = useWorkspace();
  const access = useAccess();
  const failure = useApiFailure();
  const snackbar = useSnackbar();
  const dialog = useDialog();
  const haptics = useHaptics();
  const { t } = useI18n();
  const preview = shallowRef<SquareIcon | null>(null);
  const preparing = ref(false);

  function clearPreview(): void {
    if (preview.value) URL.revokeObjectURL(preview.value.url);
    preview.value = null;
  }

  async function prepare(file: File): Promise<void> {
    preparing.value = true;
    try {
      clearPreview();
      preview.value = await squareIcon(file);
    } catch (cause) {
      void snackbar.show({ message: cause instanceof Error ? cause.message : String(cause) });
    } finally {
      preparing.value = false;
    }
  }

  function target() {
    const current = app.value;
    const credentials = current ? credentialsOf(current.accountId) : null;
    return current && credentials ? { current, credentials } : null;
  }

  /** The app row takes the server's answer - its new URL, or none - so every screen follows. */
  const change = useMutation({
    mutationFn: async (icon: SquareIcon | null) => {
      const scope = target();
      if (!scope) throw new Error(t("api.unauthorized"));
      let url: string | null = null;
      if (icon) {
        const response = await appIconApi.upload(
          scope.credentials,
          scope.current.id,
          icon.bytes,
          icon.contentType,
        );
        url = response.icon_url ?? null;
      } else {
        await appIconApi.remove(scope.credentials, scope.current.id);
      }
      await setAppIcon(rdb, scope.current.accountId, scope.current.id, url);
    },
    onSuccess: (_, icon) => {
      if (icon) {
        haptics.confirm();
        clearPreview();
      }
      void snackbar.show({ message: t(icon ? "appIcon.saved" : "appIcon.removed") });
    },
    onError: (cause) => {
      void snackbar.show({ message: failure.describe(cause) });
    },
  });

  function upload(): Promise<boolean> {
    const icon = preview.value;
    if (!icon || !target() || change.isPending.value) return Promise.resolve(false);
    return change.mutateAsync(icon).then(
      () => true,
      () => false,
    );
  }

  async function remove(): Promise<void> {
    if (!target() || change.isPending.value) return;
    const confirmed = await dialog.confirm({
      headline: t("appIcon.removeHeadline"),
      text: t("appIcon.removeText"),
      confirmLabel: t("appIcon.remove"),
      dismissLabel: t("recording.cancel"),
      destructive: true,
    });
    if (!confirmed) return;
    await change.mutateAsync(null).catch(() => undefined);
  }

  onScopeDispose(clearPreview);

  return {
    canChange: computed(() => access.allows("admin")),
    preview,
    preparing,
    busy: change.isPending,
    prepare,
    upload,
    remove,
    cancel: clearPreview,
  };
}
