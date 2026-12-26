import type { StepStatus } from "../utils/reporter.js";
import type { BuildFinish, BuildStart, BuildStep } from "../services/wire.js";

/** The subset of `CloudClient` the tracker talks to, so tests need no HTTP. */
export interface BuildApi {
  createBuild(cloudAppId: string, input: BuildStart, timeoutMs: number): Promise<{ id: string }>;
  buildEvent(
    buildId: string,
    input: { step: BuildStep; status: StepStatus; message: string },
    timeoutMs: number,
  ): Promise<unknown>;
  finishBuild(buildId: string, input: BuildFinish, timeoutMs: number): Promise<unknown>;
}

export interface TrackerOptions {
  /** Per request. */
  timeoutMs?: number;
  /** How long `finish` waits for the queue to drain before giving up on it. */
  flushTimeoutMs?: number;
  /** Events beyond this many waiting are dropped rather than queued. */
  maxQueue?: number;
  /** Between two tries at reporting the end. */
  retryDelayMs?: number;
}

const FAILURES_BEFORE_SILENCE = 2;
const FINISH_TRIES = 3;

const PIPELINE_TO_BUILD_STEP: Readonly<Record<string, BuildStep>> = {
  resolve: "resolve",
  assets: "assets",
  web: "web",
  "native-config": "native",
  sync: "sync",
  bundle: "bundle",
  compile: "bundle",
  sign: "sign",
  upload: "upload",
};

/** The build-status step a pipeline step reports as, or null for steps the server does not track. */
export function toBuildStep(pipelineStep: string): BuildStep | null {
  return PIPELINE_TO_BUILD_STEP[pipelineStep] ?? null;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms).unref();
  });
}

/** Unlike `delay`, keeps the process alive: nothing else may be pending between two tries. */
function pause(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Best-effort live build status. Every call returns at once; requests run one at a time in order
 * on a background chain with a short timeout, and nothing here ever throws into the deploy. Steps
 * stop being sent once two in a row fail. The end is always sent, and tried again, because a
 * deploy that never reports it reads as running for hours after it is done.
 */
export class BuildTracker {
  private chain: Promise<void>;
  private readonly id: Promise<string | null>;
  private pending = 0;
  private failures = 0;
  private closed = false;
  private abandoned = false;
  private readonly timeoutMs: number;
  private readonly flushTimeoutMs: number;
  private readonly maxQueue: number;
  private readonly retryDelayMs: number;

  private constructor(
    private readonly api: BuildApi | null,
    create: (() => Promise<{ id: string }>) | null,
    options: TrackerOptions,
  ) {
    this.timeoutMs = options.timeoutMs ?? 3_000;
    this.flushTimeoutMs = options.flushTimeoutMs ?? 10_000;
    this.maxQueue = options.maxQueue ?? 64;
    this.retryDelayMs = options.retryDelayMs ?? 500;
    this.id = create
      ? create().then(
          (build) => (typeof build?.id === "string" ? build.id : null),
          () => null,
        )
      : Promise.resolve(null);
    this.chain = this.id.then(
      () => undefined,
      () => undefined,
    );
  }

  /** Starts creating the build in the background; never waits for it. */
  static start(
    api: BuildApi,
    cloudAppId: string,
    input: BuildStart,
    options: TrackerOptions = {},
  ): BuildTracker {
    const timeoutMs = options.timeoutMs ?? 3_000;
    return new BuildTracker(api, () => api.createBuild(cloudAppId, input, timeoutMs), options);
  }

  /** A tracker that reports nothing, for dry runs. */
  static disabled(): BuildTracker {
    return new BuildTracker(null, null, {});
  }

  private enqueue(send: (api: BuildApi, id: string) => Promise<unknown>): void {
    if (!this.api || this.closed) return;
    const api = this.api;
    this.pending += 1;
    this.chain = this.chain.then(async () => {
      try {
        const id = await this.id;
        if (id && !this.abandoned) await send(api, id);
      } catch {
        return;
      } finally {
        this.pending -= 1;
      }
    });
  }

  private async sendFinish(api: BuildApi, id: string, input: BuildFinish): Promise<void> {
    for (let left = FINISH_TRIES; left > 0 && !this.abandoned; left -= 1) {
      try {
        await api.finishBuild(id, input, this.timeoutMs);
        return;
      } catch {
        if (left > 1) await pause(this.retryDelayMs);
      }
    }
  }

  /** Queues a step event; pipeline steps the server does not track are ignored. */
  step(pipelineStep: string, status: StepStatus, message: string): void {
    const step = toBuildStep(pipelineStep);
    if (!step || this.pending >= this.maxQueue) return;
    this.enqueue(async (api, id) => {
      if (this.failures >= FAILURES_BEFORE_SILENCE) return;
      this.failures += 1;
      await api.buildEvent(id, { step, status, message: message.slice(0, 2_000) }, this.timeoutMs);
      this.failures = 0;
    });
  }

  /** The build id if creation has finished within `waitMs`, for the upload's `build_id`. */
  async buildId(waitMs = 1_000): Promise<string | undefined> {
    const id = await Promise.race([this.id, delay(waitMs).then(() => null)]);
    return id ?? undefined;
  }

  /**
   * Queues the finish and waits for the queue to drain, at most `flushTimeoutMs`. The first end
   * given is the one reported.
   */
  async finish(input: BuildFinish, flushTimeoutMs = this.flushTimeoutMs): Promise<void> {
    const end = input.error ? { ...input, error: input.error.slice(0, 4_000) } : input;
    this.enqueue((api, id) => this.sendFinish(api, id, end));
    this.closed = true;
    await Promise.race([this.chain, delay(flushTimeoutMs)]);
    this.abandoned = true;
  }
}
