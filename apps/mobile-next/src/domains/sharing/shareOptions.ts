import { roleRank, type AppRole, type ShareTarget } from "@capuchoo/core";
import type { Channel, NativeBuild } from "@/domains/catalog/catalog.repository";
import type { Environment } from "@/shared/database/schema";

/** What sharing needs of a build; the library knows this much of builds it has no catalogue for. */
export type SharedBuild = Pick<
  NativeBuild,
  "id" | "version_name" | "version_code" | "flavour" | "size_bytes" | "sha256"
>;

export interface ShareOption {
  key: string;
  target: ShareTarget;
  /** The channel's or the build's id, as the server takes it. */
  id: string;
  channelName: string | null;
  environment: Environment | null;
  paused: boolean;
  /** The build someone gets today: the exact one, or what the channel serves now. */
  build: SharedBuild;
}

export type LinkBlock = "role" | "prodRole" | "paused";

const ORDER: Record<Environment | "none", number> = { prod: 0, staging: 1, dev: 2, none: 3 };

function byImportance(a: Channel, b: Channel): number {
  return (
    Number(a.kind === "client") - Number(b.kind === "client") ||
    ORDER[a.environment ?? "none"] - ORDER[b.environment ?? "none"] ||
    a.name.localeCompare(b.name)
  );
}

function buildOption(build: SharedBuild): ShareOption {
  return {
    key: `build:${build.id}`,
    target: "build",
    id: build.id,
    channelName: null,
    environment: build.flavour,
    paused: false,
    build,
  };
}

/**
 * What can be shared, best first. From a build: that build, then the channels serving it. From the
 * app: what each channel serves, production first; an app no channel serves yet offers its newest
 * build, so Share never opens on nothing while there is something to send.
 */
export function shareOptions(
  channels: readonly Channel[],
  natives: readonly SharedBuild[],
  build: SharedBuild | null,
): ShareOption[] {
  const byId = new Map(natives.map((row) => [row.id, row]));
  const served = [...channels].sort(byImportance).flatMap((channel): ShareOption[] => {
    const current = channel.current_native_id ? byId.get(channel.current_native_id) : undefined;
    if (!current || (build && current.id !== build.id)) return [];
    return [
      {
        key: `channel:${channel.id}`,
        target: "channel",
        id: channel.id,
        channelName: channel.name,
        environment: channel.environment,
        paused: channel.paused === 1,
        build: current,
      },
    ];
  });
  if (build) return [buildOption(build), ...served];
  if (served.length > 0) return served;
  const newest = natives[0];
  return newest ? [buildOption(newest)] : [];
}

/** Why this role cannot make a link to an option - the server's own rule, known before asking. */
export function linkBlock(
  option: Pick<ShareOption, "environment" | "paused">,
  role: AppRole,
  prodRole: AppRole,
): LinkBlock | null {
  if (roleRank(role) < roleRank("developer")) return "role";
  if (option.environment === "prod" && roleRank(role) < roleRank(prodRole)) return "prodRole";
  return option.paused ? "paused" : null;
}
