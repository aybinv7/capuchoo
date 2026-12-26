import type { DeviceFilter } from "@/domains/fleet/deviceFilter";
import type { DeviceRefineState } from "../types";

const DAY_MS = 86_400_000;
const MAX_DAYS = 365;

function text(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

/** The filters another screen opened the list with: `?active=1&version=1.2.0&channel=<id>`. */
export function refineFromQuery(query: Record<string, unknown>): DeviceRefineState {
  const days = Number(query.active);
  return {
    activeDays: Number.isInteger(days) && days > 0 && days <= MAX_DAYS ? days : null,
    channelId: text(query.channel),
    version: text(query.version),
  };
}

export function isRefined(refine: DeviceRefineState): boolean {
  return Object.values(refine).some((value) => value !== null);
}

/** The same filter for the phone's own rows, with "the last so many days" counted from `now`. */
export function toDeviceFilter(refine: DeviceRefineState, now: number): DeviceFilter {
  return {
    activeSince: refine.activeDays
      ? new Date(now - refine.activeDays * DAY_MS).toISOString()
      : null,
    channelId: refine.channelId,
    version: refine.version,
  };
}
