import type { Channel } from "@/domains/catalog/catalog.repository";
import type { ArtefactKind } from "./artefact";

export interface Move {
  channel: Pick<Channel, "environment" | "paused">;
  kind: ArtefactKind;
  rollback?: boolean;
}

/**
 * The sentences that say which phones a move reaches, as message keys taking `channel` and
 * `version`. A paused channel reaches none until it is resumed, and Android never installs a lower
 * build number, so rolling a native build back leaves the phones that have the newer one as they
 * are.
 */
export function reachNotes({ channel, kind, rollback = false }: Move): string[] {
  const production = channel.environment === "prod";
  const paused = channel.paused === 1;
  const kept = rollback && kind === "native";
  if (!paused && !kept) return [production ? "delivery.deliver.textProd" : "delivery.deliver.text"];
  return [
    ...(production ? ["delivery.reach.production"] : []),
    ...(paused ? ["delivery.reach.paused"] : []),
    ...(kept ? ["delivery.reach.nativeRollback"] : []),
  ];
}
