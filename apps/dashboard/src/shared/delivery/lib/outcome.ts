import { artefactLabel } from "../../lib/format";
import type { Artefact, Channel } from "../../types/release";

type Target = Pick<Channel, "name" | "paused">;

const named = (artefacts: readonly Artefact[]) => artefacts.map(artefactLabel).join(" and ");

/** The message after a channel moved forward: "live" only when phones can really get it. */
export const deliveredText = (artefacts: readonly Artefact[], channel: Target): string =>
  channel.paused
    ? `${channel.name} is set to ${named(artefacts)}. It is paused: resume it to reach phones`
    : `${named(artefacts)} ${artefacts.length === 1 ? "is" : "are"} live on ${channel.name}`;

/** The message after a rollback. */
export const rolledBackText = (artefact: Artefact, channel: Target): string =>
  channel.paused
    ? `${channel.name} rolled back to ${named([artefact])}. It is paused: resume it to reach phones`
    : `${channel.name} rolled back to ${named([artefact])}`;
