let loader: Promise<typeof import("@rrweb/replay")> | null = null;

/** rrweb's player and its stylesheet, fetched once on first use and shared by every player. */
export function loadReplay() {
  loader ??= Promise.all([import("@rrweb/replay"), import("@rrweb/replay/dist/style.css")]).then(
    ([module]) => module,
  );
  return loader;
}
