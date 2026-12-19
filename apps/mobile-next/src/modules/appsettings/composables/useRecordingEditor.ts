import type { RecordingRuleRow } from "@/domains/recording/recording.repository";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import type { DraftChange } from "../utils/recordingDraft";
import { useLeaveGuard } from "./useLeaveGuard";
import { useRecordingDraft } from "./useRecordingDraft";
import { useRecordingRules } from "./useRecordingRules";

/**
 * The recording screen's behaviour. Edits stay in a draft; Save names every change and, when the
 * app has a production channel, says so before anything reaches a device. Leaving with unsaved
 * changes asks first, and so does removing an override or ending a live recording - each acts on
 * real phones the moment it lands.
 */
export function useRecordingEditor(options: { leave: () => void }) {
  const rules = useRecordingRules();
  const draft = useRecordingDraft(rules.layer);
  const dialog = useDialog();
  const { app } = useWorkspace();
  const { t } = useI18n();

  const editable = computed(() => rules.canEdit.value && !rules.busy.value);

  function describe(change: DraftChange): string {
    if (change.key === "mode")
      return t("recording.change.mode", {
        from: t(`recording.mode.${change.from}`),
        to: t(`recording.mode.${change.to}`),
      });
    if (change.key === "wifiOnly")
      return t(change.to ? "recording.change.wifiOn" : "recording.change.wifiOff");
    const parts = [
      ...change.added.map((trigger) =>
        t("recording.change.triggerOn", { trigger: t(`recording.triggers.${trigger}`) }),
      ),
      ...change.removed.map((trigger) =>
        t("recording.change.triggerOff", { trigger: t(`recording.triggers.${trigger}`) }),
      ),
    ];
    return parts.join(" · ");
  }

  async function save(): Promise<void> {
    if (!draft.dirty.value || !editable.value) return;
    const summary = draft.changes.value.map(describe).join(" · ");
    const reach = rules.hasProduction.value
      ? t("recording.confirm.production", { app: app.value?.name ?? "" })
      : t("recording.confirm.everyDevice", { app: app.value?.name ?? "" });
    const confirmed = await dialog.confirm({
      headline: t("recording.confirm.headline"),
      text: `${summary}. ${reach}`,
      confirmLabel: t("recording.confirm.save"),
      dismissLabel: t("recording.confirm.keepEditing"),
    });
    if (!confirmed) return;
    await rules.saveLayer(draft.draft.value);
  }

  function discard(): void {
    draft.reset();
  }

  useLeaveGuard({
    when: () => draft.dirty.value,
    ask: () =>
      dialog.confirm({
        headline: t("recording.discard.headline"),
        text: t("recording.discard.text"),
        confirmLabel: t("recording.discard.confirm"),
        dismissLabel: t("recording.discard.keep"),
        destructive: true,
      }),
    leave: () => {
      draft.reset();
      void nextTick(options.leave);
    },
  });

  async function remove(rule: RecordingRuleRow, target: string): Promise<void> {
    const confirmed = await dialog.confirm({
      headline: t("recording.removeConfirm.headline", { target }),
      text: t("recording.removeConfirm.text"),
      confirmLabel: t("recording.remove"),
      dismissLabel: t("recording.cancel"),
      destructive: true,
    });
    if (confirmed) await rules.remove(rule);
  }

  async function endLive(rule: RecordingRuleRow, target: string): Promise<void> {
    const confirmed = await dialog.confirm({
      headline: t("recording.endLiveConfirm.headline", { target }),
      text: t("recording.endLiveConfirm.text"),
      confirmLabel: t("recording.endLive"),
      dismissLabel: t("recording.cancel"),
    });
    if (confirmed) await rules.endLive(rule);
  }

  return { rules, draft, editable, save, discard, remove, endLive };
}
