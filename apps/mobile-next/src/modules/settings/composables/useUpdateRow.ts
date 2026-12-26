import { selfUpdate } from "@/shared/updates/selfUpdate";
import { formatRelative } from "@/shared/utils/format/format";

export type UpdateRowState = "checking" | "applying" | "offer" | "problem" | "current" | "unknown";

const TICK_MS = 30_000;

/**
 * Capuchoo's own update as one row: what it says and what a tap on it does. An update that is
 * waiting is applied, and stays on offer when a later check gets no answer; otherwise a tap checks
 * again. While either runs, a tap does nothing.
 */
export function useUpdateRow() {
  const { t, locale } = useI18n();
  const haptics = useHaptics();
  const now = useTimestamp({ interval: TICK_MS });
  const status = selfUpdate.status;

  const state = computed<UpdateRowState>(() => {
    const { checking, applying, offer, problem, checkedAt } = status.value;
    if (applying) return "applying";
    if (checking) return "checking";
    if (problem?.kind === "refused") return "problem";
    if (offer) return "offer";
    if (problem) return "problem";
    return checkedAt === null ? "unknown" : "current";
  });
  const busy = computed(() => state.value === "checking" || state.value === "applying");

  const headline = computed(() => {
    const version = status.value.offer?.version;
    return version && !busy.value ? t("selfUpdate.native", { version }) : t("selfUpdate.check");
  });

  const checked = computed(() =>
    status.value.checkedAt === null
      ? null
      : formatRelative(
          new Date(status.value.checkedAt).toISOString(),
          locale.value,
          Math.max(now.value, status.value.checkedAt),
        ),
  );

  const supporting = computed(() => {
    const { offer, problem } = status.value;
    switch (state.value) {
      case "checking":
        return t("selfUpdate.checking");
      case "applying":
        return t("selfUpdate.applying");
      case "problem":
        return problem?.kind === "refused"
          ? t("selfUpdate.refused", { reason: problem.detail })
          : t("selfUpdate.unreachable");
      case "offer":
        return t(offer?.kind === "native" ? "selfUpdate.howNative" : "selfUpdate.howBundle");
      case "current":
        return t("selfUpdate.current", { when: checked.value });
      default:
        return t("selfUpdate.never");
    }
  });

  async function act(): Promise<void> {
    if (busy.value) return;
    try {
      if (status.value.offer) {
        await selfUpdate.apply();
        return;
      }
      await selfUpdate.check();
      await nextTick();
      if (!status.value.problem) haptics.confirm();
    } catch (error) {
      console.warn("[self-update] the updater could not be asked", error);
    }
  }

  return {
    status,
    state,
    busy,
    waiting: computed(() => (busy.value ? null : status.value.offer)),
    headline,
    supporting,
    act,
  };
}
