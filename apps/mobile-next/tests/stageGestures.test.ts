import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { effectScope, ref } from "vue";
import { useStageGestures } from "../src/modules/sessions/composables/useStageGestures.js";

const BOX = { left: 0, top: 0, width: 200, height: 400, right: 200, bottom: 400 };

function setup(controlling: boolean) {
  const calls: string[] = [];
  const scope = effectScope();
  const handlers = scope.run(() =>
    useStageGestures({
      surface: ref({ getBoundingClientRect: () => BOX } as unknown as HTMLElement),
      viewport: ref({ width: 400, height: 800 }),
      scale: ref(0.5),
      controlling: ref(controlling),
      on: {
        pointer: (x, y) => calls.push(`pointer ${x},${y}`),
        pointerOff: () => calls.push("off"),
        tap: (x, y) => calls.push(`tap ${x},${y}`),
        scroll: (x, y, dx, dy) => calls.push(`scroll ${dx},${dy}`),
      },
    }),
  )!;
  const event = (x: number, y: number) =>
    ({
      clientX: x,
      clientY: y,
      pointerId: 1,
      currentTarget: { setPointerCapture: () => undefined },
    }) as unknown as PointerEvent;
  return { calls, handlers, event, scope };
}

afterEach(() => vi.useRealTimers());

describe("stage gestures", () => {
  test("without control a finger only points, in the app's own pixels", () => {
    const { calls, handlers, event } = setup(false);
    handlers.onDown(event(50, 100));
    handlers.onMove(event(60, 100));
    handlers.onUp(event(60, 100));
    expect(calls).toEqual(["pointer 100,200", "pointer 120,200", "off"]);
  });

  test("with control a quick touch that stays put is a tap", () => {
    const { calls, handlers, event } = setup(true);
    handlers.onDown(event(50, 100));
    handlers.onMove(event(53, 102));
    handlers.onUp(event(53, 102));
    expect(calls).toEqual(["tap 106,204"]);
  });

  test("with control a drag scrolls the way the content follows the finger, and never taps", () => {
    vi.useFakeTimers();
    const { calls, handlers, event } = setup(true);
    handlers.onDown(event(100, 300));
    handlers.onMove(event(100, 250));
    handlers.onMove(event(100, 200));
    handlers.onUp(event(100, 200));
    expect(calls).toEqual(["scroll 0,200"]);
  });

  test("a second finger is ignored and a cancelled touch stops pointing", () => {
    const { calls, handlers, event } = setup(false);
    handlers.onDown(event(50, 100));
    handlers.onDown({ ...event(10, 10), pointerId: 2 } as PointerEvent);
    handlers.onCancel(event(50, 100));
    expect(calls).toEqual(["pointer 100,200", "off"]);
  });
});
