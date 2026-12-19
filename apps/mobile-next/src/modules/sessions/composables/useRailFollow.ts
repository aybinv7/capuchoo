const RESUME_MS = 4000;

/** Where `row` must scroll its rail to so it sits in the middle; clamped to the scrollable range. */
export function centredOffset(
  row: { top: number; height: number },
  rail: { height: number; scrollHeight: number },
): number {
  const wanted = row.top - (rail.height - row.height) / 2;
  return Math.max(0, Math.min(wanted, rail.scrollHeight - rail.height));
}

/**
 * Keeps the row the playhead reached in the middle of the rail, the way synced lyrics follow a
 * song. A finger or wheel on the rail means the person is reading: following stops until they come
 * back with `resume`, or - while playing - after a few seconds of leaving it alone. Only intent
 * pauses it: the rail's own smooth scroll fires scroll events too, and must not count.
 */
export function useRailFollow(input: {
  rail: Ref<HTMLElement | null>;
  current: Ref<number>;
  playing: Ref<boolean>;
}) {
  const following = ref(true);
  const reduced = useReducedMotion();
  let idle: ReturnType<typeof setTimeout> | null = null;

  function clearIdle(): void {
    if (idle !== null) clearTimeout(idle);
    idle = null;
  }

  function centre(smooth: boolean): void {
    const rail = input.rail.value;
    if (!rail) return;
    const row = rail.querySelector<HTMLElement>(
      `[data-index="${Math.max(0, input.current.value)}"]`,
    );
    if (!row) return;
    rail.scrollTo({
      top: centredOffset(
        { top: row.offsetTop, height: row.offsetHeight },
        { height: rail.clientHeight, scrollHeight: rail.scrollHeight },
      ),
      behavior: smooth && !reduced.value ? "smooth" : "auto",
    });
  }

  function interrupt(): void {
    following.value = false;
    clearIdle();
  }

  function release(): void {
    clearIdle();
    if (!input.playing.value || following.value) return;
    idle = setTimeout(resume, RESUME_MS);
  }

  function resume(): void {
    clearIdle();
    following.value = true;
    centre(true);
  }

  /** Back to following at once, for when the list itself was swapped and nothing should glide. */
  function recentre(): void {
    clearIdle();
    following.value = true;
    centre(false);
  }

  watch(
    [input.current, following],
    () => {
      if (following.value) centre(true);
    },
    { flush: "post" },
  );
  watch(input.playing, (playing) => {
    if (playing && !following.value) release();
    else if (!playing) clearIdle();
  });

  useEventListener(input.rail, "pointerdown", interrupt, { passive: true });
  useEventListener(input.rail, "wheel", interrupt, { passive: true });
  useEventListener(input.rail, "pointerup", release, { passive: true });
  useEventListener(input.rail, "pointercancel", release, { passive: true });
  onScopeDispose(clearIdle);

  return { following, resume, recentre, pause: interrupt, centre };
}
