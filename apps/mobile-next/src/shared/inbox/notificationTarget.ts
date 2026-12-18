import type { TabId } from "@/app/tabs";

export interface NotificationTarget {
  tab: TabId;
  path: string;
}

/**
 * Where a notification leads, from its kind and payload alone: a channel move opens the channel,
 * a new build opens the build. Someone whose bar has no Channels section is taken to the build
 * instead. Anything without enough to go on leads nowhere, and the caller stays on the inbox
 * rather than guessing.
 */
export function notificationTarget(
  kind: string,
  data: Readonly<Record<string, string>>,
  options: { channels: boolean },
): NotificationTarget | null {
  const artefact =
    data.artefact_id && (data.artefact_kind === "native" || data.artefact_kind === "ota")
      ? `/builds/${data.artefact_kind === "ota" ? "bundle" : "native"}/${data.artefact_id}/`
      : null;
  switch (kind) {
    case "build":
      return artefact ? { tab: "builds", path: artefact } : null;
    case "delivery":
    case "rollback":
    case "paused":
    case "resumed":
      if (options.channels && data.channel_id)
        return { tab: "channels", path: `/channels/${data.channel_id}/` };
      return artefact ? { tab: "builds", path: artefact } : null;
    default:
      return null;
  }
}
