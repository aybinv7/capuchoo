import type { Component } from "vue";
import Succeeded from "~icons/material-symbols/check-rounded";
import Failed from "~icons/material-symbols/close-rounded";
import Running from "~icons/material-symbols/progress-activity";
import Waiting from "~icons/material-symbols/schedule-outline-rounded";
import Cancelled from "~icons/material-symbols/block-rounded";
import Skipped from "~icons/material-symbols/redo-rounded";
import Info from "~icons/material-symbols/info-outline-rounded";

export type RunTone = "success" | "rec" | "select" | "neutral";

interface StatusLook {
  icon: Component;
  tone: RunTone;
  spins: boolean;
}

const LOOKS: Record<string, StatusLook> = {
  succeeded: { icon: markRaw(Succeeded), tone: "success", spins: false },
  failed: { icon: markRaw(Failed), tone: "rec", spins: false },
  running: { icon: markRaw(Running), tone: "select", spins: true },
  queued: { icon: markRaw(Waiting), tone: "neutral", spins: false },
  pending: { icon: markRaw(Waiting), tone: "neutral", spins: false },
  waiting: { icon: markRaw(Waiting), tone: "neutral", spins: false },
  cancelled: { icon: markRaw(Cancelled), tone: "neutral", spins: false },
  skipped: { icon: markRaw(Skipped), tone: "neutral", spins: false },
  info: { icon: markRaw(Info), tone: "neutral", spins: false },
};

/** How any build, job or step status looks: one glyph, one tone, and whether it is under way. */
export function statusLook(status: string): StatusLook {
  return LOOKS[status] ?? LOOKS.queued!;
}

export const RUN_TONES: Record<RunTone, string> = {
  success: "bg-success-container text-on-success-container",
  rec: "bg-rec-container text-on-rec-container",
  select: "bg-select-container text-on-select-container",
  neutral: "bg-surface-container-highest text-on-surface-variant",
};

export const RUN_INKS: Record<RunTone, string> = {
  success: "text-success",
  rec: "text-rec",
  select: "text-on-surface",
  neutral: "text-on-surface-variant",
};

const TERMINAL = new Set(["succeeded", "failed", "cancelled", "skipped"]);

export function isFinished(status: string): boolean {
  return TERMINAL.has(status);
}

/** How long a part of a run took, or has taken so far; null when it ended and nobody said when. */
export function partMs(
  part: { status: string; start: string | null; end: string | null },
  now = Date.now(),
): number | null {
  return !part.end && isFinished(part.status) ? null : elapsedMs(part.start, part.end, now);
}

/** Elapsed time between two instants, or until now while still running; null before it started. */
export function elapsedMs(
  start: string | null,
  end: string | null,
  now = Date.now(),
): number | null {
  if (!start) return null;
  const from = Date.parse(start);
  const to = end ? Date.parse(end) : now;
  return Number.isFinite(from) && Number.isFinite(to) ? Math.max(0, to - from) : null;
}
