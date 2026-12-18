import { useAssistSession, type AssistStart } from "@capuchoo/replay";
import { liveApi } from "@/shared/api/live";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { useLiveStage } from "./useLiveStage";

/**
 * The agent's side of assisting one device from this phone. Opening the screen asks the device;
 * leaving it ends the session, so a phone is never left asked. Pointing, taps and scrolls carry the
 * element under them, so the device can find the same one even if its layout differs slightly.
 */
export function useAssistScreen(input: {
  deviceUuid: string;
  root: Ref<HTMLElement | null>;
  stage: Ref<HTMLElement | null>;
}) {
  const { app } = useWorkspace();
  const credentials = () => {
    const current = app.value;
    const found = current ? credentialsOf(current.accountId) : null;
    if (!found) throw new Error("signed out");
    return found;
  };

  let stage: ReturnType<typeof useLiveStage> | null = null;
  const session = useAssistSession(input.deviceUuid, (events) => stage?.push(events), {
    start: (deviceUuid) => liveApi.startAssist<AssistStart>(credentials(), deviceUuid),
    end: (sessionId) => liveApi.endAssist(credentials(), sessionId),
  });

  stage = useLiveStage({
    root: input.root,
    stage: input.stage,
    assets: computed(() => (session.phase.value === "starting" ? null : session.assets.value)),
    safeArea: session.safeArea,
    insetsKnown: session.viewportKnown,
  });
  const live = stage.live;

  return {
    session,
    live,
    controlling: computed(() => session.control.value === "granted"),
    gestures: {
      pointer: (x: number, y: number) => session.pointer(x, y, live.anchorAt(x, y)),
      pointerOff: () => session.pointerOff(),
      tap: (x: number, y: number) => session.tap(x, y, live.anchorAt(x, y)),
      scroll: (x: number, y: number, dx: number, dy: number) =>
        session.scroll(x, y, dx, dy, live.anchorAt(x, y)),
    },
  };
}
