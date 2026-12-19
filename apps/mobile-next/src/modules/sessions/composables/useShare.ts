import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { useCopy } from "@/shared/composables/clipboard/useCopy";

export interface ShareContent {
  title: string;
  text: string;
  url?: string;
}

const isCancel = (error: unknown) =>
  (error instanceof DOMException && error.name === "AbortError") ||
  (error instanceof Error && /cancel/i.test(error.message));

/**
 * Hands text to the system share sheet: the native plugin on a device, the Web Share API where a
 * browser has it, and the clipboard when neither does - a native build that predates the plugin
 * rejects the call, and that must still end with the text somewhere the person can paste it.
 * Dismissing the sheet is a choice, not a failure, so it says nothing.
 */
export function useShare() {
  const { t } = useI18n();
  const snackbar = useSnackbar();
  const { copy } = useCopy();

  async function viaSystem(content: ShareContent): Promise<boolean> {
    if (Capacitor.isPluginAvailable("Share")) {
      const { value } = await Share.canShare();
      if (value) {
        await Share.share({ ...content, dialogTitle: content.title });
        return true;
      }
    }
    if (typeof navigator.share === "function") {
      await navigator.share(content);
      return true;
    }
    return false;
  }

  async function share(content: ShareContent): Promise<void> {
    const text = content.url ? `${content.text}\n${content.url}` : content.text;
    try {
      if (await viaSystem(content)) return;
    } catch (error) {
      if (isCancel(error)) return;
      void snackbar.show({ message: t("replay.share.fallback") });
    }
    await copy(text, content.title);
  }

  return { share };
}
