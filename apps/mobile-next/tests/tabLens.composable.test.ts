import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { effectScope, nextTick, ref } from "vue";
import { useTabLens } from "../src/shared/composables/navigation/useTabLens.js";
import { LENS_HOLD_MS } from "../src/shared/utils/navigation/tabLens.js";

const SLOT = 68;
const SLOTS = 5;
const LEFT = 20;

function fakeRow() {
  const captured = new Set<number>();
  const slots = Array.from({ length: SLOTS }, (_, index) => ({
    getBoundingClientRect: () => ({ left: LEFT + 10 + index * SLOT, width: SLOT }),
  }));
  return {
    getBoundingClientRect: () => ({ left: LEFT, width: SLOTS * SLOT + 20 }),
    querySelectorAll: () => slots,
    setPointerCapture: (id: number) => captured.add(id),
    hasPointerCapture: (id: number) => captured.has(id),
    releasePointerCapture: (id: number) => captured.delete(id),
  } as unknown as HTMLElement;
}

function pointer(type: string, clientX: number, clientY = 0, pointerId = 1): PointerEvent {
  return Object.assign(new Event(type), {
    pointerId,
    clientX,
    clientY,
    pointerType: "touch",
    button: 0,
  }) as unknown as PointerEvent;
}

function centerOf(index: number): number {
  return LEFT + 10 + index * SLOT + SLOT / 2;
}

function setup() {
  const enabled = ref(true);
  const place = vi.fn();
  const tick = vi.fn();
  const commit = vi.fn();
  const scope = effectScope();
  const lens = scope.run(() => useTabLens({ row: ref(fakeRow()), enabled, place, tick, commit }));
  if (!lens) throw new Error("no composable");
  return { lens, enabled, place, tick, commit, scope };
}

describe("useTabLens", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("requestAnimationFrame", (run: () => void) => setTimeout(run, 16));
    vi.stubGlobal("cancelAnimationFrame", (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test("a tap lifts nothing and commits nothing", () => {
    const { lens, commit, tick } = setup();
    lens.onPointerDown(pointer("pointerdown", centerOf(1)));
    window.dispatchEvent(pointer("pointerup", centerOf(1)));
    vi.advanceTimersByTime(LENS_HOLD_MS * 2);
    expect(lens.lifted.value).toBe(false);
    expect(commit).not.toHaveBeenCalled();
    expect(tick).not.toHaveBeenCalled();
  });

  test("holding lifts the pill over the pressed destination with a tick", () => {
    const { lens, tick } = setup();
    lens.onPointerDown(pointer("pointerdown", centerOf(2)));
    vi.advanceTimersByTime(LENS_HOLD_MS);
    expect(lens.lifted.value).toBe(true);
    expect(lens.hovered.value).toBe(2);
    expect(tick).toHaveBeenCalledTimes(1);
  });

  test("dragging ticks once per new destination and letting go commits the last", () => {
    const { lens, tick, commit, place } = setup();
    lens.onPointerDown(pointer("pointerdown", centerOf(0)));
    vi.advanceTimersByTime(LENS_HOLD_MS);
    for (let x = centerOf(0); x <= centerOf(3); x += 6)
      window.dispatchEvent(pointer("pointermove", x));
    vi.advanceTimersByTime(16);
    expect(lens.hovered.value).toBe(3);
    expect(tick).toHaveBeenCalledTimes(4);
    window.dispatchEvent(pointer("pointerup", centerOf(3)));
    expect(commit).toHaveBeenCalledWith(3);
    expect(lens.lifted.value).toBe(false);
    expect(place).toHaveBeenLastCalledWith(centerOf(3) - LEFT, true);
  });

  test("a sideways slide lifts without waiting for the hold", () => {
    const { lens } = setup();
    lens.onPointerDown(pointer("pointerdown", centerOf(1)));
    window.dispatchEvent(pointer("pointermove", centerOf(1) + 12));
    expect(lens.lifted.value).toBe(true);
  });

  test("a vertical move gives up before lifting", () => {
    const { lens, commit } = setup();
    lens.onPointerDown(pointer("pointerdown", centerOf(1), 0));
    window.dispatchEvent(pointer("pointermove", centerOf(1), -30));
    vi.advanceTimersByTime(LENS_HOLD_MS * 2);
    window.dispatchEvent(pointer("pointerup", centerOf(1), -30));
    expect(lens.lifted.value).toBe(false);
    expect(commit).not.toHaveBeenCalled();
  });

  test("a cancelled pointer drops the pill without opening anything", () => {
    const { lens, commit } = setup();
    lens.onPointerDown(pointer("pointerdown", centerOf(1)));
    vi.advanceTimersByTime(LENS_HOLD_MS);
    window.dispatchEvent(pointer("pointercancel", centerOf(1)));
    expect(lens.lifted.value).toBe(false);
    expect(commit).not.toHaveBeenCalled();
  });

  test("hiding the bar mid-drag drops the gesture", async () => {
    const { lens, enabled, commit } = setup();
    lens.onPointerDown(pointer("pointerdown", centerOf(1)));
    vi.advanceTimersByTime(LENS_HOLD_MS);
    enabled.value = false;
    await nextTick();
    window.dispatchEvent(pointer("pointerup", centerOf(1)));
    expect(lens.lifted.value).toBe(false);
    expect(commit).not.toHaveBeenCalled();
  });

  test("the click that trails a drop is swallowed, a later one is not", () => {
    vi.stubGlobal("performance", { now: () => Date.now() });
    const { lens } = setup();
    lens.onPointerDown(pointer("pointerdown", centerOf(1)));
    vi.advanceTimersByTime(LENS_HOLD_MS);
    window.dispatchEvent(pointer("pointerup", centerOf(1)));
    const trailingStop = vi.fn();
    lens.swallowClick({
      stopPropagation: trailingStop,
      preventDefault: vi.fn(),
    } as unknown as MouseEvent);
    expect(trailingStop).toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    const laterStop = vi.fn();
    lens.swallowClick({
      stopPropagation: laterStop,
      preventDefault: vi.fn(),
    } as unknown as MouseEvent);
    expect(laterStop).not.toHaveBeenCalled();
  });

  test("a second finger is ignored while one drags", () => {
    const { lens, commit } = setup();
    lens.onPointerDown(pointer("pointerdown", centerOf(0), 0, 1));
    vi.advanceTimersByTime(LENS_HOLD_MS);
    lens.onPointerDown(pointer("pointerdown", centerOf(4), 0, 2));
    window.dispatchEvent(pointer("pointerup", centerOf(4), 0, 2));
    expect(lens.lifted.value).toBe(true);
    window.dispatchEvent(pointer("pointerup", centerOf(0), 0, 1));
    expect(commit).toHaveBeenCalledWith(0);
  });
});
