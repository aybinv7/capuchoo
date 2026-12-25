import type { Ref } from "vue";
import { shouldDismiss } from "../utils/sheetDrag";

export interface SheetDrag {
  onPointerdown: (event: PointerEvent) => void;
  onPointermove: (event: PointerEvent) => void;
  onPointerup: (event: PointerEvent) => void;
  onPointercancel: () => void;
}

/**
 * Dragging a top sheet up by its grip. The panel follows the finger through `--top-sheet-drag`,
 * written straight to its style so a drag renders nothing in Vue; `data-dragging` holds its
 * transition off meanwhile. Letting go closes it or lets it settle back.
 */
export function useSheetDrag(
  panel: Readonly<Ref<HTMLElement | null>>,
  dismiss: () => void,
): SheetDrag {
  let drag: { id: number; from: number; y: number; at: number; velocity: number } | null = null;

  function settle(): void {
    panel.value?.removeAttribute("data-dragging");
    panel.value?.style.removeProperty("--top-sheet-drag");
    drag = null;
  }

  return {
    onPointerdown(event) {
      if (drag || event.button !== 0 || !panel.value) return;
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
      drag = {
        id: event.pointerId,
        from: event.clientY,
        y: event.clientY,
        at: event.timeStamp,
        velocity: 0,
      };
      panel.value.setAttribute("data-dragging", "");
    },
    onPointermove(event) {
      if (drag?.id !== event.pointerId) return;
      const elapsed = event.timeStamp - drag.at;
      if (elapsed > 0) drag.velocity = (drag.y - event.clientY) / elapsed;
      drag.y = event.clientY;
      drag.at = event.timeStamp;
      const offset = Math.min(0, event.clientY - drag.from);
      panel.value?.style.setProperty("--top-sheet-drag", `${offset}px`);
    },
    onPointerup(event) {
      if (drag?.id !== event.pointerId || !panel.value) return;
      const closes = shouldDismiss({
        travel: drag.from - event.clientY,
        height: panel.value.offsetHeight,
        velocity: drag.velocity,
      });
      if (!closes) {
        settle();
        return;
      }
      panel.value.removeAttribute("data-dragging");
      drag = null;
      dismiss();
    },
    onPointercancel: settle,
  };
}
