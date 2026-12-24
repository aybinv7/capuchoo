import { readonly, ref, type Ref } from "vue";

const TICK_MS = 15_000;
const STALE_MS = 1_000;
const now = ref(Date.now());
let subscribers = 0;
let timer: ReturnType<typeof setInterval> | undefined;

/** Something that appears between two ticks would otherwise read as being in the future. */
function catchUp(): void {
  if (Date.now() - now.value > STALE_MS) now.value = Date.now();
}

/**
 * One shared clock for every relative timestamp on screen, so a table of a thousand rows costs one
 * interval rather than a thousand. Call `release` from `onScopeDispose`.
 */
export function useNow(): { now: Readonly<Ref<number>>; release: () => void } {
  subscribers += 1;
  catchUp();
  if (!timer) {
    timer = setInterval(() => {
      now.value = Date.now();
    }, TICK_MS);
  }
  let released = false;
  return {
    now: readonly(now),
    release() {
      if (released) return;
      released = true;
      subscribers -= 1;
      if (subscribers === 0 && timer) {
        clearInterval(timer);
        timer = undefined;
      }
    },
  };
}
