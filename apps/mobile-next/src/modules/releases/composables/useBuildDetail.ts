import {
  findBundle,
  findNative,
  listServedChannels,
  type ServedChannel,
} from "@/domains/catalog/catalog.repository";
import { servingChannels } from "@/domains/catalog/catalog.mappers";
import type { Kysely } from "kysely";
import { getDatabase, useReactiveQuery, type Database } from "@/shared/database";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import type { Artefact } from "../utils/artefact";
import { buildPromotionRoutes } from "../utils/promotion";

export type BuildKind = "native" | "bundle";

export function isBuildKind(value: string | undefined): value is BuildKind {
  return value === "native" || value === "bundle";
}

/**
 * One build, and the channels it could go to with what each serves now. Reads `native_build`,
 * `bundle` and `channel`; the key carries the kind and id, since Framework7 keeps two build pages
 * mounted at once.
 */
export function useBuildDetail(kind: BuildKind, id: string) {
  const { app } = useWorkspace();

  async function loadArtefact(db: Kysely<Database>, accountId: string): Promise<Artefact | null> {
    if (kind === "native") {
      const row = await findNative(db, accountId, id);
      return row ? { kind, row } : null;
    }
    const row = await findBundle(db, accountId, id);
    return row ? { kind, row } : null;
  }

  const query = useReactiveQuery(
    async (): Promise<{ artefact: Artefact | null; channels: ServedChannel[] }> => {
      const current = app.value;
      if (!current) return { artefact: null, channels: [] };
      const db = getDatabase().db;
      const [artefact, channels] = await Promise.all([
        loadArtefact(db, current.accountId),
        listServedChannels(db, current.accountId, current.id),
      ]);
      return { artefact, channels };
    },
    {
      tables: ["native_build", "bundle", "channel"],
      queryKey: () => ["releases:build", app.value?.accountId, kind, id],
    },
  );

  const artefact = computed(() => query.data.value?.artefact ?? null);
  const channels = computed(() => query.data.value?.channels ?? []);
  const serving = computed(() =>
    artefact.value ? servingChannels(artefact.value.row.channels) : [],
  );

  const servedBy = computed(() => {
    const names = new Set(serving.value);
    return channels.value
      .map((served) => served.channel)
      .filter((channel) => names.has(channel.name));
  });
  const promotions = computed(() =>
    buildPromotionRoutes(id, channels.value, app.value?.sharedBuildsFrom ?? null),
  );

  return { app, artefact, channels, serving, servedBy, promotions, loading: query.loading };
}
