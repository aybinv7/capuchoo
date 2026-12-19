import { servingChannels } from "@/domains/catalog/catalog.mappers";
import type { Bundle, NativeBuild } from "@/domains/catalog/catalog.repository";
import { groupByDay, newestFirst } from "../utils/timeline";
import { flavourKey, flavoursPresent, type FlavourKey } from "./useFlavours";
import { useReleaseCatalog } from "./useReleaseCatalog";

export interface BuildItem {
  kind: "native" | "bundle";
  id: string;
  versionName: string;
  versionCode: number | null;
  flavour: "dev" | "staging" | "prod" | null;
  createdAt: string;
  sizeBytes: number;
  required: boolean;
  channels: string[];
}

export interface FlavourCount {
  key: FlavourKey;
  count: number;
}

const STORAGE_KEY = "releases:flavour";

function nativeItem(row: NativeBuild): BuildItem {
  return {
    kind: "native",
    id: row.id,
    versionName: row.version_name,
    versionCode: row.version_code,
    flavour: row.flavour,
    createdAt: row.created_at,
    sizeBytes: row.size_bytes,
    required: row.required === 1,
    channels: servingChannels(row.channels),
  };
}

function bundleItem(row: Bundle): BuildItem {
  return {
    kind: "bundle",
    id: row.id,
    versionName: row.version_name,
    versionCode: null,
    flavour: row.flavour,
    createdAt: row.created_at,
    sizeBytes: row.size_bytes,
    required: row.required === 1,
    channels: servingChannels(row.channels),
  };
}

/**
 * The releases screen: one history of native builds and OTA bundles, newest first and grouped by
 * day, for one environment at a time. The environment is remembered per app, because it is the
 * first thing a person decides and the last thing they should have to decide again. With no choice
 * yet - or a choice the app no longer has - it is the environment of the newest build.
 */
export function useBuildList() {
  const releases = useReleaseCatalog();
  const remembered = useStorage<Record<string, FlavourKey>>(STORAGE_KEY, {});
  const appKey = computed(() =>
    releases.app.value ? `${releases.app.value.accountId}:${releases.app.value.id}` : null,
  );

  const all = computed<BuildItem[]>(() =>
    newestFirst([
      ...releases.catalog.value.natives.map(nativeItem),
      ...releases.catalog.value.bundles.map(bundleItem),
    ]),
  );

  const flavours = computed<FlavourCount[]>(() => {
    const counts = new Map<FlavourKey, number>();
    for (const item of all.value) {
      const key = flavourKey(item.flavour);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return flavoursPresent(all.value).map((key) => ({ key, count: counts.get(key) ?? 0 }));
  });

  const flavour = computed<FlavourKey | null>(() => {
    const present = flavours.value.map((entry) => entry.key);
    const chosen = appKey.value ? remembered.value[appKey.value] : undefined;
    if (chosen && present.includes(chosen)) return chosen;
    const newest = all.value[0];
    return newest ? flavourKey(newest.flavour) : null;
  });

  const timeline = computed(() =>
    all.value.filter((item) => flavourKey(item.flavour) === flavour.value),
  );
  const days = computed(() => groupByDay(timeline.value));

  function choose(key: FlavourKey): void {
    if (!appKey.value) return;
    remembered.value = { ...remembered.value, [appKey.value]: key };
  }

  return { ...releases, flavours, flavour, timeline, days, choose };
}
