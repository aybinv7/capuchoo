import { catalogApi } from "@/shared/api/catalog";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { artefactLabel, type ArtefactKind } from "../utils/artefact";
import type { PointBlock } from "../utils/pointRule";
import { promotionBlocks, promotionMoves, type PromotionRoute } from "../utils/promotion";
import { reachNotes } from "../utils/reach";
import { useChannelAccess } from "./useChannelAccess";
import { useChannelChange } from "./useChannelChange";

/**
 * Moving what one channel serves to the next, both builds in one call: what moves, what the person
 * left out, why it may not go, and the name production asks for. It holds the route it was started
 * with: a release that reaches the source channel meanwhile is not the one being looked at, and must
 * not be the one that goes.
 */
export function usePromotion() {
  const { t, locale } = useI18n();
  const { app } = useWorkspace();
  const access = useChannelAccess();
  const change = useChannelChange();

  const leftOut = shallowRef<ReadonlySet<ArtefactKind>>(new Set());
  const route = shallowRef<PromotionRoute | null>(null);
  const finished = ref(false);
  const typed = ref("");
  const problem = ref<string | null>(null);

  const target = computed(() => route.value?.target.channel ?? null);
  const available = computed(() => (route.value ? promotionMoves(route.value) : []));
  const picked = computed(() =>
    available.value
      .map((move) => move.artefact)
      .filter((artefact) => !leftOut.value.has(artefact.kind)),
  );
  const blocks = computed(() =>
    route.value
      ? promotionBlocks(route.value.target, picked.value, app.value?.sharedBuildsFrom ?? null)
      : new Map<ArtefactKind, PointBlock>(),
  );

  const moves = computed(() =>
    available.value.map((move) => {
      const { kind } = move.artefact;
      const block = blocks.value.get(kind);
      return {
        ...move,
        picked: !leftOut.value.has(kind),
        refusal: block
          ? t(`delivery.blocked.${block}`, { channel: target.value?.name ?? "" })
          : null,
      };
    }),
  );
  const accessRefusal = computed(() => {
    const block = target.value ? access.blockFor(target.value) : null;
    return block ? t(`delivery.blocked.${block}`) : null;
  });
  const accepted = computed(
    () => picked.value.length > 0 && blocks.value.size === 0 && accessRefusal.value === null,
  );
  /** What production asks to be typed; null for every other channel. */
  const phrase = computed(() =>
    target.value?.environment === "prod" && accepted.value ? target.value.name : null,
  );
  const reach = computed(() => {
    const channel = target.value;
    const [first] = picked.value;
    if (!channel || !first || !accepted.value) return [];
    return reachNotes({ channel, kind: first.kind }).map((note) =>
      t(note, { channel: channel.name }),
    );
  });
  const busy = computed(() => change.busy.value !== null);
  const ready = computed(
    () =>
      accepted.value &&
      !busy.value &&
      !finished.value &&
      (phrase.value === null || typed.value.trim() === phrase.value),
  );

  function pick(kind: ArtefactKind, on: boolean): void {
    const next = new Set(leftOut.value);
    if (on) next.delete(kind);
    else next.add(kind);
    leftOut.value = next;
  }

  function start(next: PromotionRoute): void {
    route.value = next;
    leftOut.value = new Set();
    finished.value = false;
    typed.value = "";
    problem.value = null;
  }

  /** Promotes what is picked; resolves to the sentence that says so, or null when it did not go. */
  async function submit(): Promise<string | null> {
    const current = route.value;
    if (!current || !ready.value) return null;
    const { source, target: into } = current;
    const artefacts = picked.value;
    const idOf = (kind: ArtefactKind) =>
      artefacts.find((artefact) => artefact.kind === kind)?.row.id;
    const nativeId = idOf("native");
    const bundleId = idOf("bundle");

    problem.value = null;
    const outcome = await change.run({
      channelId: into.channel.id,
      send: (credentials) =>
        catalogApi.point(credentials, into.channel.id, {
          ...(nativeId ? { native_id: nativeId } : {}),
          ...(bundleId ? { bundle_id: bundleId } : {}),
          reason: `Promoted from ${source.channel.name}`,
        }),
    });
    if (!outcome.done) {
      problem.value = outcome.problem;
      return null;
    }
    finished.value = true;
    return t("promote.done", {
      versions: new Intl.ListFormat(locale.value).format(artefacts.map(artefactLabel)),
      channel: into.channel.name,
    });
  }

  return {
    route,
    moves,
    accessRefusal,
    phrase,
    typed,
    problem,
    reach,
    busy,
    ready,
    start,
    pick,
    submit,
  };
}
