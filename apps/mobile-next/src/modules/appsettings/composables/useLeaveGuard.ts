import { useOverlay } from "@cavulsqa/m3e-vue";

/**
 * Holds the page while `when` is true: Android back and the page's own back button reach the
 * overlay stack first, so the guard is asked before anything navigates. `ask` decides; on yes,
 * `leave` runs once the guard has stepped aside.
 */
export function useLeaveGuard(options: {
  when: () => boolean;
  ask: () => Promise<boolean>;
  leave: () => void;
}): void {
  let asking = false;
  useOverlay({
    open: options.when,
    dismissible: true,
    onClose: () => {
      if (asking) return;
      asking = true;
      void options
        .ask()
        .then((yes) => {
          if (yes) void nextTick(options.leave);
        })
        .finally(() => {
          asking = false;
        });
    },
  });
}
