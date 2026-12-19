import type Framework7 from "framework7/lite";
import { hideSplashScreen, whenFirstPageReady } from "@/plugins/capacitor/useSplashScreen";

export type LaunchPhase = "intro" | "reveal" | "done";

const INTRO_MS = 900;
const REVEAL_MS = 560;
const GIVE_UP_MS = 6000;

const phase = shallowRef<LaunchPhase>("intro");

/**
 * The launch, in three beats. The native splash only shows a still icon (Android 12+ allows
 * nothing more), so the moment the web overlay has painted the same mark on the same paper it
 * takes over and the native one fades under it. The overlay plays at least `INTRO_MS` - long
 * enough to read, short enough never to be the wait - and holds while the first page loads, then
 * reveals the app through the mark's dot. A launch never waits on the animation.
 */
export function useLaunchSplash() {
  /** Also arms a last resort: whatever fails during boot, the overlay never stays over the app. */
  function handOver(): void {
    requestAnimationFrame(() => requestAnimationFrame(hideSplashScreen));
    window.setTimeout(() => (phase.value = "done"), GIVE_UP_MS);
  }

  async function play(app: Framework7, reduced: boolean): Promise<void> {
    const intro = new Promise((resolve) => window.setTimeout(resolve, reduced ? 0 : INTRO_MS));
    await Promise.all([whenFirstPageReady(app), intro]);
    phase.value = "reveal";
    window.setTimeout(() => (phase.value = "done"), reduced ? 200 : REVEAL_MS);
  }

  return { phase: readonly(phase), handOver, play };
}
