import { parseVersion } from "@capuchoo/core";
import { artefactLabel, formatCount } from "../../lib/format";
import type { Artefact, Bundle, Channel, NativeBuild } from "../../types/release";
import type { NativeShare } from "../../types/stats";

export type NoticeId = "paused" | "native-rollback" | "older-builds" | "test-name";

/** Something true about a move that the versions alone do not say. It never blocks the move. */
export interface DeliveryNotice {
  id: NoticeId;
  text: string;
}

export interface NoticeFacts {
  channel: Pick<Channel, "name" | "paused" | "environment">;
  /** What the channel would serve after the move. */
  artefacts: readonly Artefact[];
  /** The native build the channel serves now. */
  currentNative: NativeBuild | null;
  /** Native builds the channel's phones run. */
  phones: readonly NativeShare[];
  rollback?: boolean;
}

const phonesText = (count: number) =>
  `${formatCount(count, true)} ${count === 1 ? "phone" : "phones"}`;

const countPhones = (phones: readonly NativeShare[], test: (share: NativeShare) => boolean) =>
  phones.filter(test).reduce((sum, share) => sum + share.devices, 0);

function pausedNotice({ channel }: NoticeFacts): DeliveryNotice | null {
  if (!channel.paused) return null;
  return {
    id: "paused",
    text: `${channel.name} is paused. No phone receives this until the channel is resumed.`,
  };
}

function nativeRollbackNotice(facts: NoticeFacts, native: NativeBuild): DeliveryNotice | null {
  if (!facts.rollback) return null;
  const newer = countPhones(
    facts.phones,
    (share) => share.platform === native.platform && share.version_code > native.version_code,
  );
  const who =
    newer > 0
      ? `${phonesText(newer)} already ${newer === 1 ? "runs" : "run"} a newer build and ${newer === 1 ? "keeps" : "keep"} it`
      : "A phone that already runs a newer build keeps it";
  return {
    id: "native-rollback",
    text: `${who}: a phone never installs a lower build number. Only new installs get ${artefactLabel(native)}. To repair phones, publish a new build.`,
  };
}

function olderBuildsNotice(
  facts: NoticeFacts,
  bundle: Bundle,
  native: NativeBuild | null,
): DeliveryNotice | null {
  if ((bundle.min_native_version ?? 0) > 0 || !native || native.platform !== bundle.platform)
    return null;
  const older = countPhones(
    facts.phones,
    (share) => share.platform === native.platform && share.version_code < native.version_code,
  );
  if (older === 0) return null;
  return {
    id: "older-builds",
    text: `${phonesText(older)} on ${facts.channel.name} ${older === 1 ? "runs" : "run"} an older app than ${artefactLabel(native)} and ${older === 1 ? "takes" : "take"} this bundle too, since it names no minimum build. If it needs something only the new app has, publish it with --min-native ${native.version_code}.`,
  };
}

function testNameNotice(facts: NoticeFacts): DeliveryNotice | null {
  if (facts.channel.environment !== "prod" || facts.rollback) return null;
  const named = facts.artefacts.find((artefact) => parseVersion(artefact.version_name)?.prerelease);
  if (!named) return null;
  return {
    id: "test-name",
    text: `This release is named ${named.version_name}, and people on ${facts.channel.name} will see that name. A build keeps the name it was published with.`,
  };
}

/** What to say beside a delivery, a promotion or a rollback, the most important first. */
export function deliveryNotices(facts: NoticeFacts): DeliveryNotice[] {
  if (facts.artefacts.length === 0) return [];
  const native = facts.artefacts.find((artefact) => artefact.kind === "native") ?? null;
  const bundle = facts.artefacts.find((artefact) => artefact.kind === "ota") ?? null;
  return [
    pausedNotice(facts),
    native && nativeRollbackNotice(facts, native),
    bundle && olderBuildsNotice(facts, bundle, native ?? facts.currentNative),
    testNameNotice(facts),
  ].filter((notice): notice is DeliveryNotice => Boolean(notice));
}
