import { m3e } from "@/plugins/m3e.plugin";

const ZONE = 96;
const OPEN_AT = 56;
const VERTICAL_GIVES_UP = 14;
const CLAIMED = "input, textarea, select, [contenteditable], .m3-slider, [data-no-drawer-swipe]";

function scrollsSideways(target: EventTarget | null): boolean {
  for (let node = target instanceof Element ? target : null; node; node = node.parentElement) {
    if (node.matches(CLAIMED)) return true;
    if (node.scrollWidth > node.clientWidth + 1) {
      const overflow = getComputedStyle(node).overflowX;
      if (overflow === "auto" || overflow === "scroll") return true;
    }
  }
  return false;
}

/**
 * Opens the drawer when a finger drags from the start side of a section's root, as the menu
 * button does. With gesture navigation Android owns the outermost strip of each edge as "back",
 * so the swipe may start anywhere in the first 96px rather than at the edge itself. It stays out
 * of the way of anything that is already a horizontal gesture - a carousel, chips, a slider, a
 * field - and of any open overlay. Touch events, not pointer events: a pointer is cancelled the
 * moment the browser considers the touch a pan, and this has to watch the whole drag.
 */
export function useDrawerSwipe(input: { enabled: () => boolean; open: () => void }) {
  let start: { x: number; y: number; direction: 1 | -1 } | null = null;

  function down(event: TouchEvent): void {
    start = null;
    const touch = event.touches[0];
    if (!touch || event.touches.length > 1 || !input.enabled()) return;
    if (m3e.config.overlays.entries.value.length > 0) return;
    const rtl = document.documentElement.dir === "rtl";
    const fromStart = rtl ? window.innerWidth - touch.clientX : touch.clientX;
    if (fromStart > ZONE || scrollsSideways(event.target)) return;
    start = { x: touch.clientX, y: touch.clientY, direction: rtl ? -1 : 1 };
  }

  function move(event: TouchEvent): void {
    const touch = event.touches[0];
    if (!start || !touch) return;
    const across = (touch.clientX - start.x) * start.direction;
    const down = Math.abs(touch.clientY - start.y);
    if (down > VERTICAL_GIVES_UP && down > across) {
      start = null;
      return;
    }
    if (across > OPEN_AT && across > down * 1.5) {
      start = null;
      input.open();
    }
  }

  function end(): void {
    start = null;
  }

  useEventListener(window, "touchstart", down, { passive: true });
  useEventListener(window, "touchmove", move, { passive: true });
  useEventListener(window, "touchend", end, { passive: true });
  useEventListener(window, "touchcancel", end, { passive: true });
}
