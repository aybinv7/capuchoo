import { readonly, shallowRef, type DeepReadonly, type ShallowRef } from "vue";

const open = shallowRef(false);

export interface AppSwitcherState {
  open: DeepReadonly<ShallowRef<boolean>>;
  show: () => void;
  close: () => void;
  set: (value: boolean) => void;
}

/**
 * The sheet that chooses the app every section is about. The shell renders it once; the button in
 * each section's bar and an empty section open it, so the state is shared like the drawer's.
 */
export function useAppSwitcher(): AppSwitcherState {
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
