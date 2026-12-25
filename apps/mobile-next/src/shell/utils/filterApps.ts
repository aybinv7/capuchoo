/** The apps whose name or bundle id contains `term`; every app when it is blank. */
export function filterApps<T extends { name: string; bundle_id: string }>(
  apps: readonly T[],
  term: string,
): readonly T[] {
  const needle = term.trim().toLocaleLowerCase();
  if (!needle) return apps;
  return apps.filter(
    (app) =>
      app.name.toLocaleLowerCase().includes(needle) ||
      app.bundle_id.toLocaleLowerCase().includes(needle),
  );
}
