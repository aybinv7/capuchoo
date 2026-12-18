import type { Ref } from "vue";
import { servingChannels } from "@/domains/catalog/catalog.mappers";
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

/**
 * The builds screen: which flavours exist, and for the chosen one its native builds and OTA
 * bundles, newest first. The chosen flavour falls back to the first present one, so a stale choice
 * after switching apps never shows an empty list over builds that exist.
 */
export function useBuildList(chosen: Ref<FlavourKey | null>) {
  const releases = useReleaseCatalog();

  const flavours = computed(() =>
    flavoursPresent([...releases.catalog.value.natives, ...releases.catalog.value.bundles]),
  );
  const flavour = computed<FlavourKey | null>(() =>
    chosen.value && flavours.value.includes(chosen.value)
      ? chosen.value
      : (flavours.value[0] ?? null),
  );

  const natives = computed<BuildItem[]>(() =>
    releases.catalog.value.natives
      .filter((row) => flavourKey(row.flavour) === flavour.value)
      .map((row) => ({
        kind: "native",
        id: row.id,
        versionName: row.version_name,
        versionCode: row.version_code,
        flavour: row.flavour,
        createdAt: row.created_at,
        sizeBytes: row.size_bytes,
        required: row.required === 1,
        channels: servingChannels(row.channels),
      })),
  );

  const bundles = computed<BuildItem[]>(() =>
    releases.catalog.value.bundles
      .filter((row) => flavourKey(row.flavour) === flavour.value)
      .map((row) => ({
        kind: "bundle",
        id: row.id,
        versionName: row.version_name,
        versionCode: null,
        flavour: row.flavour,
        createdAt: row.created_at,
        sizeBytes: row.size_bytes,
        required: row.required === 1,
        channels: servingChannels(row.channels),
      })),
  );

  return { ...releases, flavours, flavour, natives, bundles };
}
