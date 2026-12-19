import { Capacitor } from "@capacitor/core";
import { SplashScreen } from "@capacitor/splash-screen";
import type Framework7 from "framework7/lite";

const PAGE_TIMEOUT_MS = 4000;
const NATIVE_FADE_MS = 160;

/**
 * `launchAutoHide` is off in `capacitor.config.ts`, so the native splash stays up until this is
 * called. Hiding it on a frame boundary avoids a flash of an unpainted shell between the two.
 */
export function hideSplashScreen(): void {
  if (!Capacitor.isNativePlatform()) return;
  requestAnimationFrame(() => void SplashScreen.hide({ fadeOutDuration: NATIVE_FADE_MS }));
}

const inActiveTab = (element: Element | null | undefined) =>
  Boolean(element?.closest(".tab-active, .view-main"));

/**
 * Resolves once the visible tab's first page has rendered - route components load lazily, so the
 * shell alone would show an empty screen with a navigation bar for a beat. A page that never
 * arrives (a failed chunk) still resolves after a few seconds, so nothing waits on it forever.
 */
export function whenFirstPageReady(app: Framework7): Promise<void> {
  if (document.querySelector(".tab-active .page-current, .view-main .page-current"))
    return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      app.off("pageInit", onPage);
      resolve();
    };
    const onPage = (page: { el?: Element }) => {
      if (inActiveTab(page.el)) finish();
    };
    const timer = window.setTimeout(finish, PAGE_TIMEOUT_MS);
    app.on("pageInit", onPage);
  });
}
