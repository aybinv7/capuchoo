import type { AssistNotice, AssistOutcome } from "@capuchoo/replay";

const NOTICE_KEYS = {
  accepted: "assist.notice.accepted",
  "control-granted": "assist.notice.controlGranted",
  "control-denied": "assist.notice.controlDenied",
  "control-returned": "assist.notice.controlReturned",
  "touch-blocked": "assist.notice.touchBlocked",
  "no-control": "assist.notice.noControl",
  "rate-limited": "assist.notice.rateLimited",
} as const;

/** The package says what happened as codes; this is where they become the agent's own language. */
export function useAssistTexts() {
  const { t } = useI18n();

  function outcomeText(outcome: AssistOutcome): string {
    if (outcome.reason !== "failed") return t(`assist.ended.${outcome.reason}`);
    if (outcome.cause === "refused") return t("assist.refused");
    return t("assist.ended.failed");
  }

  function noticeText(notice: AssistNotice): string {
    if (notice.kind === "refused")
      return t("assist.notice.refused", { action: notice.action, reason: notice.reason });
    return t(NOTICE_KEYS[notice.kind]);
  }

  return { outcomeText, noticeText };
}
