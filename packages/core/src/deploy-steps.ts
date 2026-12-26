import { isTerminalBuildStatus, type BuildStatus } from "./pipeline.js";
import { lostEnd } from "./run-outcome.js";

export type DeployEventStatus = "running" | "succeeded" | "failed" | "skipped" | "info";

/** One report of the CLI: a step started, or how it ended. A step sends two or more. */
export interface DeployEvent {
  step: string;
  status: DeployEventStatus;
  message: string | null;
  created_at: string | Date;
}

export interface DeployStep {
  step: string;
  /** `cancelled` when the deploy stopped on it; `info` when it never said more than a message. */
  status: DeployEventStatus | "cancelled";
  message: string | null;
  started_at: string;
  ended_at: string | null;
}

/** The CLI's deploy steps in the order it runs them; others follow in order of appearance. */
export const DEPLOY_STEP_ORDER = [
  "resolve",
  "assets",
  "web",
  "native",
  "sync",
  "bundle",
  "sign",
  "upload",
] as const;

const iso = (value: string | Date): string =>
  typeof value === "string" ? value : value.toISOString();

function applied(known: DeployStep | undefined, event: DeployEvent): DeployStep {
  const at = iso(event.created_at);
  const says = event.status === "info" ? null : event.status;
  return {
    step: event.step,
    status: says ?? known?.status ?? "info",
    message: event.message ?? known?.message ?? null,
    started_at: known?.started_at ?? at,
    ended_at: says === null ? (known?.ended_at ?? null) : says === "running" ? null : at,
  };
}

/**
 * The steps of a deploy, one each, from the events it reported in order. The events are a log: a
 * step's `running` stays in it after its `succeeded`, so drawing them as they come shows every
 * step running for ever.
 *
 * The CLI runs one step at a time and stops at the first failure, so a step whose end was lost
 * ended well if another started after it. The last one open reads as `deploy` ended, by the rule
 * of `lostEnd`.
 */
export function deploySteps(events: readonly DeployEvent[], deploy: BuildStatus): DeployStep[] {
  const steps = new Map<string, DeployStep>();
  let current: string | null = null;
  for (const event of events) {
    if (event.status === "running") {
      const left = current === null || current === event.step ? undefined : steps.get(current);
      if (left?.status === "running")
        steps.set(left.step, { ...left, status: "succeeded", ended_at: iso(event.created_at) });
      current = event.step;
    }
    steps.set(event.step, applied(steps.get(event.step), event));
  }
  const seen = [...steps.keys()];
  const rank = (step: string): number => {
    const index = (DEPLOY_STEP_ORDER as readonly string[]).indexOf(step);
    return index === -1 ? DEPLOY_STEP_ORDER.length + seen.indexOf(step) : index;
  };
  const over = isTerminalBuildStatus(deploy);
  return [...steps.values()]
    .map((step) =>
      over && step.status === "running" ? { ...step, status: lostEnd(deploy) } : step,
    )
    .sort((a, b) => rank(a.step) - rank(b.step));
}
