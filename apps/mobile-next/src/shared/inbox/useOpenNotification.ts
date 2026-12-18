import { until } from "@vueuse/core";
import { useActiveTab } from "@/shared/composables/navigation/useActiveTab";
import { useVisibleTabs } from "@/shared/composables/navigation/useVisibleTabs";
import { useFocusApp } from "@/shared/workspace/focusApp";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { notificationTarget } from "./notificationTarget";

export interface NotificationPlace {
  accountId: string;
  organizationId: string;
  appId: string;
}

const SETTLE_MS = 3000;

/**
 * Opens what a notification is about. It brings the app into context first and waits for the
 * shell to select it, because which sections exist - and so where the notification may lead -
 * depends on the role on that app, override included. Resolves whether it navigated.
 */
export function useOpenNotification() {
  const focus = useFocusApp();
  const workspace = useWorkspace();
  const visible = useVisibleTabs();
  const { open } = useActiveTab();

  return async (
    place: NotificationPlace | null,
    kind: string,
    data: Readonly<Record<string, string>>,
  ): Promise<boolean> => {
    if (place) {
      focus(place);
      const settled = await until(
        computed(
          () =>
            workspace.app.value?.id === place.appId &&
            workspace.app.value.accountId === place.accountId,
        ),
      ).toBe(true, { timeout: SETTLE_MS, throwOnTimeout: false });
      if (!settled) return false;
    }
    const target = notificationTarget(kind, data, {
      channels: visible.value.some((tab) => tab.id === "channels"),
    });
    if (!target) return false;
    open(target.tab, target.path);
    return true;
  };
}
