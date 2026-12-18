import { readonly, shallowRef, type DeepReadonly, type ShallowRef } from "vue";

const open = shallowRef(false);

export interface Drawer {
  open: DeepReadonly<ShallowRef<boolean>>;
  show: () => void;
  close: () => void;
  set: (value: boolean) => void;
}

/**
 * The shell's drawer - account, organization, apps, downloads, settings. The shell renders it once;
 * any page's menu button opens it, so the state is shared rather than owned by a page.
 */
export function useDrawer(): Drawer {
  return {
    open: readonly(open),
    show: () => {
      open.value = true;
    },
    close: () => {
      open.value = false;
    },
    set: (value) => {
      open.value = value;
    },
  };
}
