import { readonly, shallowRef } from "vue";

export type SessionFilter = "all" | "errors" | "reports";

export interface SessionRequest {
  filter: SessionFilter;
  version: string | null;
  at: number;
}

const requested = shallowRef<SessionRequest | null>(null);

/**
 * Asks the Sessions section to show a filter - the overview's "reports" chip, one of its versions -
 * without pushing a second copy of its root page. The section takes the request as the whole of
 * what it filters by and clears nothing: a later request is newer by `at`.
 */
export const sessionFilter = {
  requested: readonly(requested),
  request(filter: SessionFilter, version: string | null = null): void {
    requested.value = { filter, version, at: Date.now() };
  },
};
