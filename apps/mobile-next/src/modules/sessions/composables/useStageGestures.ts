import { toAppPoint } from "@capuchoo/replay";

/** Further than this, in screen pixels, and a touch is a drag rather than a tap. */
const TAP_SLOP_PX = 10;
const TAP_MS = 350;
/** Scrolls are sent at most this often; the rest of the drag is summed into the next one. */
const SCROLL_MS = 50;

export interface StageGestureHandlers {
  pointer: (x: number, y: number) => void;
  pointerOff: () => void;
  tap: (x: number, y: number) => void;
  scroll: (x: number, y: number, dx: number, dy: number) => void;
}

/**
 * Touch on the mirrored screen, in the app's own pixels. Without control a finger only points -
 * the user sees where to tap. With control a tap is a tap on their phone and a drag scrolls their
 * screen, the content following the finger the way it would under their own.
 */
export function useStageGestures(input: {
  surface: Ref<HTMLElement | null>;
  viewport: Ref<{ width: number; height: number } | null>;
  scale: Ref<number>;
  controlling: Ref<boolean>;
  on: StageGestureHandlers;
}) {
  let down: { x: number; y: number; at: number; id: number } | null = null;
  let last: { x: number; y: number } | null = null;
  let dragging = false;
  let pendingScroll = { dx: 0, dy: 0 };
  let scrollTimer: ReturnType<typeof setTimeout> | null = null;

  function point(event: PointerEvent) {
    const box = input.surface.value?.getBoundingClientRect();
    const viewport = input.viewport.value;
    if (!box || !viewport) return null;
    return toAppPoint(event.clientX, event.clientY, box, viewport, input.scale.value);
  }

  function flushScroll(): void {
    scrollTimer = null;
    if (!last || (pendingScroll.dx === 0 && pendingScroll.dy === 0)) return;
    input.on.scroll(last.x, last.y, pendingScroll.dx, pendingScroll.dy);
    pendingScroll = { dx: 0, dy: 0 };
  }

  function onDown(event: PointerEvent): void {
    if (down) return;
    const at = point(event);
    if (!at) return;
    (event.currentTarget as HTMLElement | null)?.setPointerCapture(event.pointerId);
    down = { x: event.clientX, y: event.clientY, at: performance.now(), id: event.pointerId };
    last = at;
    dragging = false;
    if (!input.controlling.value) input.on.pointer(at.x, at.y);
  }

  function onMove(event: PointerEvent): void {
    if (!down || event.pointerId !== down.id) return;
    const at = point(event);
    if (!at) return;
    if (!dragging && Math.hypot(event.clientX - down.x, event.clientY - down.y) > TAP_SLOP_PX)
      dragging = true;
    if (input.controlling.value) {
      if (dragging && last) {
        pendingScroll.dx += last.x - at.x;
        pendingScroll.dy += last.y - at.y;
        scrollTimer ??= setTimeout(flushScroll, SCROLL_MS);
      }
    } else input.on.pointer(at.x, at.y);
    last = at;
  }

  function onUp(event: PointerEvent): void {
    if (!down || event.pointerId !== down.id) return;
    const quick = performance.now() - down.at < TAP_MS;
    const at = point(event) ?? last;
    if (input.controlling.value) {
      if (scrollTimer) {
        clearTimeout(scrollTimer);
        flushScroll();
      }
      if (!dragging && quick && at) input.on.tap(at.x, at.y);
    } else input.on.pointerOff();
    down = null;
    dragging = false;
  }

  function onCancel(event: PointerEvent): void {
    if (!down || event.pointerId !== down.id) return;
    if (!input.controlling.value) input.on.pointerOff();
    down = null;
    dragging = false;
  }

  onScopeDispose(() => {
    if (scrollTimer) clearTimeout(scrollTimer);
  });

  return { onDown, onMove, onUp, onCancel };
}
