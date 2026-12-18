import { onScopeDispose, readonly, ref, watch, type Ref } from "vue";
import {
  LENS_CLICK_GUARD_MS,
  LENS_HOLD_MS,
  lensIntent,
  nearestIndex,
} from "@/shared/utils/navigation/tabLens";

export interface TabLensOptions {
  /** The row the destinations sit in; every destination inside it carries `data-tab-slot`. */
  readonly row: Readonly<Ref<HTMLElement | null>>;
  /** Whether a gesture may start; a gesture under way is dropped when this turns false. */
  readonly enabled: Readonly<Ref<boolean>>;
  /** Moves the pill to `x`, in pixels from the row's left edge; `settle` glides it there. */
  readonly place: (x: number, settle: boolean) => void;
  /** A light tick: the pill lifting, and each new destination under it. */
  readonly tick: () => void;
  /** The finger let go over the destination at `index`. */
  readonly commit: (index: number) => void;
}

/**
 * Press-and-drag across the bottom bar, after iOS's tab bar: holding a destination, or sliding
 * sideways from one, lifts a pill that follows the finger and names the destination under it,
 * with a tick at each new one; letting go opens it. The row is measured once per gesture and the
 * pill moved at most once a frame, by transform, so the drag never lays anything out. A plain
 * tap is left to the buttons, and the click that trails a drop is swallowed (`swallowClick`).
 */
export function useTabLens(options: TabLensOptions) {
  const lifted = ref(false);
  const hovered = ref(-1);

  let pointerId: number | null = null;
  let startX = 0;
  let startY = 0;
  let rowLeft = 0;
  let span = 0;
  let centers: number[] = [];
  let x = 0;
  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  let guardUntil = 0;

  function measure(row: HTMLElement): void {
    const box = row.getBoundingClientRect();
    rowLeft = box.left;
    span = box.width;
    centers = Array.from(row.querySelectorAll<HTMLElement>("[data-tab-slot]"), (slot) => {
      const rect = slot.getBoundingClientRect();
      return rect.left + rect.width / 2 - box.left;
    });
  }

  function schedulePlace(): void {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (lifted.value) options.place(Math.min(span, Math.max(0, x)), false);
    });
  }

  function hover(): void {
    const index = nearestIndex(centers, x);
    if (index === hovered.value) return;
    hovered.value = index;
    options.tick();
  }

  function lift(): void {
    clearTimeout(holdTimer);
    holdTimer = undefined;
    if (pointerId === null || lifted.value || centers.length === 0) return;
    const row = options.row.value;
    try {
      row?.setPointerCapture(pointerId);
    } catch {
      /* The pointer already left; the window listeners still follow it. */
    }
    hovered.value = -1;
    lifted.value = true;
    hover();
    options.place(x, false);
  }

  function release(): void {
    clearTimeout(holdTimer);
    holdTimer = undefined;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    const row = options.row.value;
    if (row && pointerId !== null && row.hasPointerCapture(pointerId)) {
      row.releasePointerCapture(pointerId);
    }
    pointerId = null;
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
  }

  function onMove(event: PointerEvent): void {
    if (event.pointerId !== pointerId) return;
    x = event.clientX - rowLeft;
    if (!lifted.value) {
      const intent = lensIntent(event.clientX - startX, event.clientY - startY);
      if (intent === "abandon") release();
      else if (intent === "lift") lift();
      return;
    }
    hover();
    schedulePlace();
  }

  function onUp(event: PointerEvent): void {
    if (event.pointerId !== pointerId) return;
    if (lifted.value) {
      guardUntil = performance.now() + LENS_CLICK_GUARD_MS;
      const index = hovered.value;
      const center = centers[index];
      if (center !== undefined) options.place(center, true);
      lifted.value = false;
      if (index >= 0) options.commit(index);
    }
    release();
  }

  function onCancel(event: PointerEvent): void {
    if (event.pointerId !== pointerId) return;
    lifted.value = false;
    release();
  }

  function onPointerDown(event: PointerEvent): void {
    const row = options.row.value;
    if (!row || !options.enabled.value || pointerId !== null) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    measure(row);
    pointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    x = event.clientX - rowLeft;
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    window.addEventListener("pointercancel", onCancel, { passive: true });
    holdTimer = setTimeout(lift, LENS_HOLD_MS);
  }

  function swallowClick(event: MouseEvent): void {
    if (performance.now() >= guardUntil) return;
    event.stopPropagation();
    event.preventDefault();
  }

  watch(options.enabled, (enabled) => {
    if (enabled || pointerId === null) return;
    lifted.value = false;
    release();
  });

  onScopeDispose(release);

  return {
    lifted: readonly(lifted),
    hovered: readonly(hovered),
    onPointerDown,
    swallowClick,
  };
}
