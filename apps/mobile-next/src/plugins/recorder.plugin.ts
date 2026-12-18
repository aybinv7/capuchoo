import { createRecorder } from "@capuchoo/recorder";
import { updaterIdentity } from "@capuchoo/recorder/updater";
import RecorderWorker from "@/shared/recording/recorder.worker?worker";

/** Signing in sends a password and answers with a token; neither belongs in a recording. */
const NEVER_RECORDED = /^\/api\/auth\//;

type Recorder = ReturnType<typeof createRecorder>;
let instance: Recorder | null = null;

/**
 * Capuchoo records its own sessions to its own server, so shaking the phone reports a problem in
 * Capuchoo like in any app it ships. One phone holds data from several servers and organizations
 * while recording goes to one, so the database is not recorded at all, every input is masked, and
 * sign-in traffic is skipped. Nothing is sent until that server's recording rules ask for it.
 *
 * Built on first start rather than at import: `main.ts` calls `notifyAppReady()` right after its
 * imports, and anything thrown while importing would stop that call and roll a good bundle back.
 */
function recorder(): Recorder {
  instance ??= createRecorder({
    identity: updaterIdentity(),
    worker: () => new RecorderWorker(),
    replay: { maskAllInputs: true },
    network: { ignore: (url) => NEVER_RECORDED.test(url.pathname) },
    onShake: () => instance?.report(),
  });
  return instance;
}

/** Loaded and started by `main.ts` only when a server is configured, so an unconfigured build never carries it. */
export async function startRecorder(): Promise<void> {
  await recorder().start();
}
