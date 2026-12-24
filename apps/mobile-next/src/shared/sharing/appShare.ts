import { readonly, shallowRef } from "vue";

/** What the Share sheet opens on: one build, or the app and whatever its channels serve now. */
export interface ShareSubject {
  accountId: string;
  appId: string;
  nativeId: string | null;
}

const subject = shallowRef<ShareSubject | null>(null);
const isOpen = shallowRef(false);

/**
 * Opens the one Share sheet, which the shell mounts above every page. Modules only say what to
 * share, so the overview, a build and the library all end in the same place. The subject outlives
 * the closing, so the sheet does not empty while it slides away.
 */
export const appShare = {
  subject: readonly(subject),
  isOpen: readonly(isOpen),
  open: (next: ShareSubject): void => {
    subject.value = next;
    isOpen.value = true;
  },
  close: (): void => {
    isOpen.value = false;
  },
};
