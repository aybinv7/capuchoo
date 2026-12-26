import type { ExpressionBuilder, ExpressionWrapper, SqlBool } from "kysely";
import type { Database } from "@/shared/database/schema";

/** What narrows a device list; the server is asked the same, so the two agree on who is in it. */
export interface DeviceFilter {
  /** ISO time: only devices heard from since. */
  activeSince?: string | null;
  channelId?: string | null;
  /** The web version they run; `builtin` for the ones that never applied a bundle. */
  version?: string | null;
}

/** The filter as a condition on `device`; one that narrows nothing is always true. */
export function matchesDevice(filter: DeviceFilter) {
  return (
    eb: ExpressionBuilder<Database, "device">,
  ): ExpressionWrapper<Database, "device", SqlBool> => {
    const conditions: ExpressionWrapper<Database, "device", SqlBool>[] = [];
    if (filter.activeSince) conditions.push(eb("last_seen_at", ">=", filter.activeSince));
    if (filter.channelId) conditions.push(eb("channel_id", "=", filter.channelId));
    if (filter.version === "builtin")
      conditions.push(
        eb.or([eb("version_name", "is", null), eb("version_name", "in", ["", "builtin"])]),
      );
    else if (filter.version) conditions.push(eb("version_name", "=", filter.version));
    return eb.and(conditions);
  };
}
