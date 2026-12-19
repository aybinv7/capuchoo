import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { effectScope, ref } from "vue";
import { useScrubber } from "../src/modules/sessions/composables/useScrubber.js";

function fakePlayer(playing = false) {
  const seeks: number[] = [];
  const player = {
    time: ref(1000),
    playing: ref(playing),
    seek: vi.fn<(ms: number) => void>((ms) => {
      seeks.push(ms);
      player.time.value = ms;
    }),
    play: vi.fn<() => void>(() => {
      player.playing.value = true;
    }),
    pause: vi.fn<() => void>(() => {
      player.playing.value = false;
    }),
  };
  return { player, seeks };
}

function scrubberFor(player: ReturnType<typeof fakePlayer>["player"]) {
  const scope = effectScope();
  const scrubber = scope.run(() => useScrubber(player as never))!;
  return { scrubber, stop: () => scope.stop() };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("requestAnimationFrame", (work: FrameRequestCallback) =>
    setTimeout(() => work(performance.now()), 0),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("scrubbing a replay", () => {
  test("a drag moves the shown time at once and coalesces the screen's seeks", () => {
    const { player, seeks } = fakePlayer();
    const { scrubber, stop } = scrubberFor(player);
    scrubber.begin();
    for (let ms = 1100; ms <= 3000; ms += 100) scrubber.move(ms);
    expect(scrubber.time.value).toBe(3000);
    expect(seeks.length).toBe(0);
    vi.advanceTimersByTime(200);
    expect(seeks).toEqual([3000]);
    stop();
  });

  test("release seeks exactly where the finger stopped and resumes play", () => {
    const { player, seeks } = fakePlayer(true);
    const { scrubber, stop } = scrubberFor(player);
    scrubber.begin();
    expect(player.pause).toHaveBeenCalledOnce();
    scrubber.move(4200);
    scrubber.end();
    expect(seeks.at(-1)).toBe(4200);
    expect(player.play).toHaveBeenCalledOnce();
    expect(scrubber.time.value).toBe(4200);
    vi.advanceTimersByTime(500);
    expect(seeks).toEqual([4200]);
    stop();
  });

  test("a paused replay stays paused; a step without a drag seeks at once", () => {
    const { player, seeks } = fakePlayer(false);
    const { scrubber, stop } = scrubberFor(player);
    scrubber.move(2500);
    expect(seeks).toEqual([2500]);
    scrubber.begin();
    scrubber.move(2600);
    scrubber.end();
    expect(player.play).not.toHaveBeenCalled();
    stop();
  });
});
