import { readonly, shallowRef } from "vue";

export type SessionFilter = "all" | "errors" | "reports";

const requested = shallowRef<{ filter: SessionFilter; at: number } | null>(null);

/**
 * Asks the Sessions section to show a filter - the overview's "reports" chip - without pushing a
 * second copy of its root page. The section takes the request and clears nothing: a later request
 * is newer by `at`.
 */
export const sessionFilter = {
  requested: readonly(requested),
  request(filter: SessionFilter): void {
    requested.value = { filter, at: Date.now() };
  },
};
