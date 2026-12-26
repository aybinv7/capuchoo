import { furthestChannel, promotedPointers, promotionTargets } from "@capuchoo/core";
import type { Artefact, Channel, ReleaseCatalog } from "../../types/release";
import {
  channelsServing,
  findArtefact,
  previewPointer,
  type ArtefactKind,
  type PointerPreview,
} from "./eligibility";

export interface PromotionRoute {
  /** The channel furthest along that serves the release now. */
  source: Channel;
  /** The release channels of the next environment the app has. */
  targets: Channel[];
}

/** Where a release may go next, or null when no release channel serves it or none comes after. */
export function promotionRoute(
  artefact: Artefact,
  channels: readonly Channel[],
): PromotionRoute | null {
  const source = furthestChannel(
    channelsServing(artefact.id, channels).filter((channel) => channel.kind === "release"),
  );
  if (!source) return null;
  const targets = promotionTargets(source.environment, channels);
  return targets.length > 0 ? { source, targets } : null;
}

/** What `target` would take over from `source`: at most one native build and one bundle. */
export function promotedArtefacts(
  source: Channel,
  target: Channel,
  catalog: ReleaseCatalog,
): Artefact[] {
  const pointers = promotedPointers(source, target);
  return [pointers.nativeId, pointers.bundleId].flatMap((id) => {
    const artefact = id ? findArtefact(catalog, id) : undefined;
    return artefact ? [artefact] : [];
  });
}

/**
 * The channels that what `source` serves may go on to, less those already serving the same. Empty
 * unless the app builds once for every channel.
 */
export function channelTargets(source: Channel, catalog: ReleaseCatalog): Channel[] {
  if (catalog.shared_builds_from === null || source.kind !== "release") return [];
  return promotionTargets(source.environment, catalog.channels).filter(
    (target) => promotedArtefacts(source, target, catalog).length > 0,
  );
}

/**
 * The verdict for each artefact when they move together. The native build counts first, as on the
 * server, so a bundle that needs it is judged against the build it will run on.
 */
export function previewPromotion(
  target: Channel,
  artefacts: readonly Artefact[],
  catalog: ReleaseCatalog,
): Map<ArtefactKind, PointerPreview> {
  const native = artefacts.find((artefact) => artefact.kind === "native");
  const bundle = artefacts.find((artefact) => artefact.kind === "ota");
  const previews = new Map<ArtefactKind, PointerPreview>();
  if (native)
    previews.set("native", previewPointer({ channel: target, artefact: native, catalog }));
  if (bundle) {
    const channel = native ? { ...target, current_native_id: native.id } : target;
    previews.set("ota", previewPointer({ channel, artefact: bundle, catalog }));
  }
  return previews;
}
