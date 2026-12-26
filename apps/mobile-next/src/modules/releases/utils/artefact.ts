import type { Bundle, NativeBuild, ServedChannel } from "@/domains/catalog/catalog.repository";

export type Artefact = { kind: "native"; row: NativeBuild } | { kind: "bundle"; row: Bundle };

export type ArtefactKind = Artefact["kind"];

/** How a person tells one build from another: its version, and a native build's number. */
export function artefactLabel(artefact: Artefact): string {
  return artefact.kind === "native"
    ? `${artefact.row.version_name} (${artefact.row.version_code})`
    : artefact.row.version_name;
}

/** What a channel serves of one kind, when this phone has its row. */
export function servedArtefact(served: ServedChannel, kind: ArtefactKind): Artefact | null {
  if (kind === "native") return served.native ? { kind, row: served.native } : null;
  return served.bundle ? { kind, row: served.bundle } : null;
}
