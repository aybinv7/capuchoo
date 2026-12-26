import type { DeployStep } from "@capuchoo/core";

/** The step to name beside the track: the failing one, else the latest still running. */
export function currentDeployStep(steps: readonly DeployStep[]): DeployStep | null {
  return (
    steps.find((step) => step.status === "failed") ??
    [...steps].reverse().find((step) => step.status === "running") ??
    steps[steps.length - 1] ??
    null
  );
}
