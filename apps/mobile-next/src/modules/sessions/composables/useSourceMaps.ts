import { bundlePath, parseStack } from "@capuchoo/core";
import { loadTraceMapping, parseMap, resolveFrames, type ResolvedFrame } from "@capuchoo/replay";
import type { TraceMap } from "@jridgewell/trace-mapping";
import type { Credentials } from "@/shared/api/http";
import { sourceMapsApi } from "@/shared/api/sourceMaps";

export type SymbolicationState = "none" | "loading" | "missing" | "mapped" | "failed";

export interface Symbolicated {
  frames: ResolvedFrame[];
  state: SymbolicationState;
}

/**
 * Puts recorded stacks back in the app's own sources for one session's version. Only the maps a
 * stack's frames point at are fetched, each once while the screen is open - a map can weigh
 * megabytes, so nothing outlives the screen. A missing or broken map leaves the frames as recorded.
 */
export function useSourceMaps(
  target: Ref<{ credentials: Credentials; appId: string; version: string } | null>,
) {
  let listed: Promise<Set<string>> | null = null;
  const maps = new Map<string, Promise<TraceMap | null>>();

  watch(
    () => target.value && `${target.value.appId}@${target.value.version}`,
    () => {
      listed = null;
      maps.clear();
    },
  );

  function uploaded(current: NonNullable<typeof target.value>): Promise<Set<string>> {
    listed ??= sourceMapsApi
      .list(current.credentials, current.appId, current.version)
      .then(
        (body) =>
          new Set(
            (body?.maps ?? [])
              .map((map) => map.path)
              .filter((path): path is string => typeof path === "string"),
          ),
      )
      .catch((error: unknown) => {
        listed = null;
        throw error;
      });
    return listed;
  }

  function mapFor(
    current: NonNullable<typeof target.value>,
    path: string,
  ): Promise<TraceMap | null> {
    let pending = maps.get(path);
    if (!pending) {
      pending = Promise.all([
        loadTraceMapping(),
        sourceMapsApi.file(current.credentials, current.appId, current.version, path),
      ])
        .then(([mapping, json]) => markRaw(parseMap(mapping, json)))
        .catch(() => null);
      maps.set(path, pending);
    }
    return pending;
  }

  async function symbolicate(stack: string): Promise<Symbolicated> {
    const frames = parseStack(stack);
    const asRecorded = (state: SymbolicationState): Symbolicated => ({
      frames: frames.map((frame) => ({ ...frame, original: null, library: frame.url === null })),
      state,
    });
    const current = target.value;
    const wanted = [
      ...new Set(
        frames
          .map((frame) => bundlePath(frame.url))
          .filter((path): path is string => path !== null)
          .map((path) => `${path}.map`),
      ),
    ];
    if (!current || !current.version || wanted.length === 0) return asRecorded("none");

    try {
      const available = await uploaded(current);
      const paths = wanted.filter((path) => available.has(path));
      if (paths.length === 0) return asRecorded("missing");
      const [mapping, loaded] = await Promise.all([
        loadTraceMapping(),
        Promise.all(paths.map((path) => mapFor(current, path))),
      ]);
      const byPath = new Map<string, TraceMap>();
      paths.forEach((path, index) => {
        const map = loaded[index];
        if (map) byPath.set(path, map);
      });
      if (byPath.size === 0) return asRecorded("failed");
      return {
        frames: resolveFrames(mapping, frames, (path) => byPath.get(path) ?? null),
        state: "mapped",
      };
    } catch {
      return asRecorded("failed");
    }
  }

  onScopeDispose(() => {
    listed = null;
    maps.clear();
  });

  return { symbolicate };
}
