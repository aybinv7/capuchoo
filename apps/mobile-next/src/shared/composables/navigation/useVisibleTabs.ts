import { computed, type ComputedRef } from "vue";
import { tabs, type TabDefinition } from "@/app/tabs";
import { useAccess } from "@/shared/access/useAccess";

/** The sections the current role is offered, in bar order. The overview is always among them. */
export function useVisibleTabs(): ComputedRef<readonly TabDefinition[]> {
  const access = useAccess();
  return computed(() => tabs.filter((tab) => access.allows(tab.minRole)));
}
