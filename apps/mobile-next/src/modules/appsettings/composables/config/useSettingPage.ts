import { useLeaveGuard } from "../useLeaveGuard";

/** The page around a setting's form: asks before edits are lost, and leaves once they are saved. */
export function useSettingPage(options: {
  dirty: () => boolean;
  save: () => Promise<boolean>;
  leave: () => void;
}) {
  const { t } = useI18n();
  const dialog = useDialog();
  const snackbar = useSnackbar();
  const done = ref(false);

  function leave(): void {
    done.value = true;
    void nextTick(options.leave);
  }

  useLeaveGuard({
    when: () => options.dirty() && !done.value,
    ask: () =>
      dialog.confirm({
        headline: t("config.discard.headline"),
        text: t("config.discard.text"),
        confirmLabel: t("config.discard.confirm"),
        dismissLabel: t("config.discard.keep"),
        destructive: true,
      }),
    leave,
  });

  async function submit(message: string): Promise<void> {
    if (!(await options.save())) return;
    void snackbar.show({ message });
    leave();
  }

  return { submit };
}
