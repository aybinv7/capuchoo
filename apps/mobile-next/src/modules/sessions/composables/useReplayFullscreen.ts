import { useOverlay } from "@cavulsqa/m3e-vue";

/**
 * The replay with nothing but the video and its transport. It registers on the overlay stack while
 * on, so Android back leaves fullscreen before it leaves the screen, as a video player's does.
 */
export function useReplayFullscreen() {
  const on = ref(false);
  useOverlay({ open: on, dismissible: true, onClose: () => (on.value = false) });
  return on;
}
