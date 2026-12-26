import { furthestChannel, promotedPointers, promotionTargets } from "@capuchoo/core";
import type { ServedChannel } from "@/domains/catalog/catalog.repository";
import { servedArtefact, type Artefact, type ArtefactKind } from "./artefact";
import { pointBlock, type PointBlock } from "./pointRule";

export interface PromotionRoute {
  source: ServedChannel;
  target: ServedChannel;
}

export interface PromotionMove {
  artefact: Artefact;
  /** What the target serves now of the same kind; null when nothing, or not on this phone. */
  from: Artefact | null;
}

/** What the target would take over: at most one native build and one bundle, the native first. */
export function promotionMoves({ source, target }: PromotionRoute): PromotionMove[] {
  const pointers = promotedPointers(source.channel, target.channel);
  const move = (kind: ArtefactKind, id: string | null): PromotionMove[] => {
    const artefact = id ? servedArtefact(source, kind) : null;
    return artefact ? [{ artefact, from: servedArtefact(target, kind) }] : [];
  };
  return [...move("native", pointers.nativeId), ...move("bundle", pointers.bundleId)];
}

/**
 * Where what a channel serves may go next: the release channels of the next environment the app
 * has, less those already serving the same. Empty unless the app builds once for every channel.
 */
export function promotionRoutes(
  source: ServedChannel,
  channels: readonly ServedChannel[],
  sharedBuildsFrom: number | null,
): PromotionRoute[] {
  const { environment, kind } = source.channel;
  if (sharedBuildsFrom === null || !environment || kind !== "release") return [];
  const next = new Set(
    promotionTargets(
      environment,
      channels.map((served) => served.channel),
    ),
  );
  return channels
    .filter((served) => next.has(served.channel))
    .map((target) => ({ source, target }))
    .filter((route) => promotionMoves(route).length > 0);
}

/** Where a build may go next, from the channel furthest along that serves it. */
export function buildPromotionRoutes(
  artefactId: string,
  channels: readonly ServedChannel[],
  sharedBuildsFrom: number | null,
): PromotionRoute[] {
  const serving = channels.filter(
    ({ channel }) =>
      channel.kind === "release" &&
      (channel.current_native_id === artefactId || channel.current_bundle_id === artefactId),
  );
  const furthest = furthestChannel(serving.map((served) => served.channel));
  const source = serving.find((served) => served.channel === furthest);
  return source ? promotionRoutes(source, channels, sharedBuildsFrom) : [];
}

/**
 * Why each build may not move, judged as the server does when both go in one call: the native build
 * first, so a bundle that needs it is checked against the build it will run on.
 */
export function promotionBlocks(
  target: ServedChannel,
  artefacts: readonly Artefact[],
  sharedBuildsFrom: number | null,
): Map<ArtefactKind, PointBlock> {
  const blocks = new Map<ArtefactKind, PointBlock>();
  let served = target;
  for (const kind of ["native", "bundle"] as const) {
    const artefact = artefacts.find((candidate) => candidate.kind === kind);
    if (!artefact) continue;
    const block = pointBlock({ served, artefact, sharedBuildsFrom });
    if (block) blocks.set(kind, block);
    if (artefact.kind === "native")
      served = {
        ...served,
        channel: { ...served.channel, current_native_id: artefact.row.id },
        native: artefact.row,
      };
  }
  return blocks;
}
