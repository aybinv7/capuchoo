import type { MaterialShapeName } from "@cavulsqa/m3e";
import { markRaw, type Component } from "vue";
import StepIcon from "~icons/material-symbols/touch-app-outline-rounded";
import ErrorIcon from "~icons/material-symbols/error-outline-rounded";
import WarningIcon from "~icons/material-symbols/warning-outline-rounded";
import RequestIcon from "~icons/material-symbols/cloud-off-outline-rounded";
import RouteIcon from "~icons/material-symbols/route-outline-rounded";
import LogIcon from "~icons/material-symbols/notes-rounded";
import CallIcon from "~icons/material-symbols/cloud-done-outline-rounded";
import ChangeIcon from "~icons/material-symbols/database-outline-rounded";
import type { ActivityKind } from "../composables/useSessionActivity";

/** One glyph per kind of activity, the same on the rail and in the detail sheet. */
export const ACTIVITY_ICONS: Record<ActivityKind, Component> = {
  step: markRaw(StepIcon),
  error: markRaw(ErrorIcon),
  warning: markRaw(WarningIcon),
  request: markRaw(RequestIcon),
  route: markRaw(RouteIcon),
  log: markRaw(LogIcon),
  call: markRaw(CallIcon),
  change: markRaw(ChangeIcon),
};

/** The kind's badge: a failure reads as `rec`, a warning as `warning`, the rest stay neutral. */
export const ACTIVITY_TONES: Record<ActivityKind, string> = {
  step: "bg-secondary-container text-on-secondary-container",
  error: "bg-rec-container text-on-rec-container",
  warning: "bg-warning-container text-on-warning-container",
  request: "bg-rec-container text-on-rec-container",
  route: "bg-surface-container-highest text-on-surface-variant",
  log: "bg-surface-container-highest text-on-surface-variant",
  call: "bg-surface-container-highest text-on-surface-variant",
  change: "bg-tertiary-container text-on-tertiary-container",
};

/** The surface the playhead's row takes, so the moment being shown carries its kind's signal. */
export const ACTIVITY_CURRENT: Record<ActivityKind, string> = {
  step: "bg-secondary-container text-on-secondary-container",
  error: "bg-rec-container text-on-rec-container",
  warning: "bg-warning-container text-on-warning-container",
  request: "bg-rec-container text-on-rec-container",
  route: "bg-surface-container-highest text-on-surface",
  log: "bg-surface-container-highest text-on-surface",
  call: "bg-surface-container-highest text-on-surface",
  change: "bg-tertiary-container text-on-tertiary-container",
};

/** The kind's shape on the detail sheet: a failure bursts, a step and a route stay calm. */
export const ACTIVITY_SHAPES: Record<ActivityKind, MaterialShapeName> = {
  step: "cookie9Sided",
  error: "burst",
  warning: "softBurst",
  request: "cookie4Sided",
  route: "circle",
  log: "square",
  call: "cookie4Sided",
  change: "pentagon",
};
