import { readonly, shallowRef } from "vue";

const token = shallowRef<string | null>(null);

/**
 * This phone's FCM token, once Firebase has issued one. Registered with every signed-in server, and
 * unregistered from a server when its account signs out, so a phone stops hearing from a server it
 * left.
 */
export const pushToken = {
  current: readonly(token),
  set(next: string | null): void {
    token.value = next;
  },
};
