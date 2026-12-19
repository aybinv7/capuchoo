const RAISE_AT = 4;
const TRAVEL = 8;

/**
 * What a pushed page's bar shows as its content scrolls: raised once anything has gone under it,
 * revealed once the page's title has. The title is the page's `[data-page-title]` - its own large
 * heading, or a hero that names it - found at scroll time, since a hero often renders only once
 * its data has loaded. `extended` is the page's extended FAB: collapsed to its icon while the
 * content scrolls down, its label back on the way up and at the top, as Material's extended FAB
 * does. Read once a frame at most, on the compositor's schedule.
 */
export function usePageBar(content: Ref<HTMLElement | null>, bar: Ref<HTMLElement | null>) {
  const raised = ref(false);
  const revealed = ref(false);
  const extended = ref(true);
  let frame = 0;
  let last = 0;

  function measure(): void {
    frame = 0;
    const scroller = content.value;
    if (!scroller) return;
    const top = scroller.scrollTop;
    raised.value = top > RAISE_AT;
    if (top <= RAISE_AT) extended.value = true;
    else if (top - last > TRAVEL) extended.value = false;
    else if (last - top > TRAVEL) extended.value = true;
    if (Math.abs(top - last) > TRAVEL || top <= RAISE_AT) last = top;
    const title = scroller.querySelector<HTMLElement>("[data-page-title]");
    const edge = bar.value?.getBoundingClientRect().bottom ?? 0;
    revealed.value = title
      ? title.getBoundingClientRect().bottom <= edge
      : scroller.scrollTop > RAISE_AT * 8;
  }

  useEventListener(
    content,
    "scroll",
    () => {
      if (frame === 0) frame = requestAnimationFrame(measure);
    },
    { passive: true },
  );
  onScopeDispose(() => cancelAnimationFrame(frame));

  return { raised, revealed, extended, measure };
}
