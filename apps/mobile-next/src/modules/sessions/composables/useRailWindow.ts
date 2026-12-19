/** The height of every row but the playhead's, which the window's spacers stand in for. */
export const RAIL_ROW_HEIGHT = 52;
const SPAN = 60;

/** The rows to draw around `anchor`: `span` either side, within `[0, count)`. */
export function windowAround(anchor: number, count: number, span = SPAN) {
  const start = Math.max(0, Math.min(anchor, count - 1) - span);
  const end = Math.min(count, Math.max(anchor, 0) + span + 1);
  return { start, end: Math.max(start, end) };
}

/**
 * Draws only the rows near what is being looked at, so a lens of thousands of console lines costs
 * the same as one of twenty. The window follows the playhead while the rail follows it, and the
 * scroll position while someone reads; spacers of the rows' fixed height keep the scrollbar, and
 * the scroll position, as if every row were there.
 */
export function useRailWindow(input: {
  rail: Ref<HTMLElement | null>;
  count: Ref<number>;
  current: Ref<number>;
  following: Ref<boolean>;
}) {
  const anchor = ref(0);
  let frame = 0;

  watch(
    [input.current, input.following],
    () => {
      if (input.following.value) anchor.value = Math.max(0, input.current.value);
    },
    { immediate: true },
  );

  function measure(): void {
    frame = 0;
    const rail = input.rail.value;
    if (!rail || input.following.value) return;
    const padding = Number.parseFloat(getComputedStyle(rail).paddingTop) || 0;
    const middle = (rail.scrollTop + rail.clientHeight / 2 - padding) / RAIL_ROW_HEIGHT;
    const index = Math.max(0, Math.min(input.count.value - 1, Math.round(middle)));
    if (Math.abs(index - anchor.value) > SPAN / 3) anchor.value = index;
  }

  useEventListener(
    input.rail,
    "scroll",
    () => {
      if (frame === 0) frame = requestAnimationFrame(measure);
    },
    { passive: true },
  );
  onScopeDispose(() => cancelAnimationFrame(frame));

  const range = computed(() => windowAround(anchor.value, input.count.value));
  const before = computed(() => range.value.start * RAIL_ROW_HEIGHT);
  const after = computed(() => (input.count.value - range.value.end) * RAIL_ROW_HEIGHT);
  return { range, before, after };
}
