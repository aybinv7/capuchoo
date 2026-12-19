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
  const busy = ref(false);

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

  async function upload(): Promise<boolean> {
    const icon = preview.value;
    const scope = target();
    if (!icon || !scope || busy.value) return false;
    busy.value = true;
    try {
      const response = await appIconApi.upload(
        scope.credentials,
        scope.current.id,
        icon.bytes,
        icon.contentType,
      );
      await setAppIcon(rdb, scope.current.accountId, scope.current.id, response.icon_url ?? null);
      haptics.confirm();
      void snackbar.show({ message: t("appIcon.saved") });
      clearPreview();
      return true;
    } catch (cause) {
      void snackbar.show({ message: failure.describe(cause) });
      return false;
    } finally {
      busy.value = false;
    }
  }

  async function remove(): Promise<void> {
    const scope = target();
    if (!scope || busy.value) return;
    const confirmed = await dialog.confirm({
      headline: t("appIcon.removeHeadline"),
      text: t("appIcon.removeText"),
      confirmLabel: t("appIcon.remove"),
      dismissLabel: t("recording.cancel"),
      destructive: true,
    });
    if (!confirmed) return;
    busy.value = true;
    try {
      await appIconApi.remove(scope.credentials, scope.current.id);
      await setAppIcon(rdb, scope.current.accountId, scope.current.id, null);
      void snackbar.show({ message: t("appIcon.removed") });
    } catch (cause) {
      void snackbar.show({ message: failure.describe(cause) });
    } finally {
      busy.value = false;
    }
  }

  onScopeDispose(clearPreview);

  return {
    canChange: computed(() => access.allows("admin")),
    preview,
    preparing,
    busy,
    prepare,
    upload,
    remove,
    cancel: clearPreview,
  };
}
