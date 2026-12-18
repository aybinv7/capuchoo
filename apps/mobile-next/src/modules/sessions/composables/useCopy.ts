/**
 * Copies text and says so. The async clipboard API is refused in some WebViews without focus or a
 * gesture it recognises, so `legacy` falls back to the selection command rather than failing quietly.
 */
export function useCopy() {
  const { t } = useI18n();
  const snackbar = useSnackbar();
  const clipboard = useClipboard({ legacy: true });
  const haptics = useHaptics();

  async function copy(text: string, what: string): Promise<void> {
    try {
      await clipboard.copy(text);
      haptics.confirm();
      void snackbar.show({ message: t("replay.copy.done", { what }) });
    } catch {
      void snackbar.show({ message: t("replay.copy.failed") });
    }
  }

  return { copy };
}
