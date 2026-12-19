import type { ReplayerHandle } from "@capuchoo/replay";

const MIN_GAP_MS = 90;

type Seekable = Pick<ReplayerHandle, "time" | "playing" | "seek" | "play" | "pause">;

/**
 * Scrubbing a replay the way a video player does. rrweb seeks by rebuilding the screen from the
 * last full snapshot and replaying up to the target, synchronously - tens of milliseconds or more
 * - so seeking on every slider move queued rebuilds faster than they finished and the thumb
 * stuttered behind the finger. Here the thumb and the time follow the finger with no replay work;
 * playback pauses for the drag; the screen catches up at most once per twice the last seek's
 * measured cost (so a heavy session updates less often, never jams); and one exact seek lands on
 * release, resuming play if it was playing. A keyboard step, with no drag, seeks at once.
 */
export function useScrubber(player: Seekable) {
  const scrubbing = ref(false);
  const target = ref(0);
  let resume = false;
  let pending: number | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastCost = 0;
  let lastAt = 0;

  function render(ms: number): void {
    const startedAt = performance.now();
    player.seek(ms);
    lastAt = performance.now();
    lastCost = lastAt - startedAt;
  }

  function flush(): void {
    timer = null;
    if (pending === null || !scrubbing.value) return;
    const ms = pending;
    pending = null;
    render(ms);
  }

  function schedule(): void {
    if (timer !== null) return;
    const wait = Math.max(0, lastAt + Math.max(MIN_GAP_MS, lastCost * 2) - performance.now());
    timer = setTimeout(() => requestAnimationFrame(flush), wait);
  }

  function begin(): void {
    if (scrubbing.value) return;
    scrubbing.value = true;
    target.value = player.time.value;
    resume = player.playing.value;
    if (resume) player.pause();
  }

  function move(ms: number): void {
    if (!scrubbing.value) {
      player.seek(ms);
      return;
    }
    target.value = ms;
    pending = ms;
    schedule();
  }

  function end(): void {
    if (!scrubbing.value) return;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    pending = null;
    scrubbing.value = false;
    render(target.value);
    if (resume) player.play();
  }

  onScopeDispose(() => {
    if (timer !== null) clearTimeout(timer);
  });

  return {
    time: computed(() => (scrubbing.value ? target.value : player.time.value)),
    scrubbing,
    begin,
    move,
    end,
  };
}
