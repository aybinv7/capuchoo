import { readonly, shallowRef } from "vue";

const unread = shallowRef(0);

/**
 * The bell's count for the account in context. The shell keeps it current from the inbox table;
 * every app bar reads it, without each one running its own query.
 */
export const inboxBadge = {
  unread: readonly(unread),
  set(count: number): void {
    unread.value = Math.max(0, count);
  },
};
