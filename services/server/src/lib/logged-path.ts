/** A request path as it may be written to a log: a share link's token opens a download, so it goes. */
export function loggedPath(path: string): string {
  return path.replace(/^(\/api\/share\/)[^/]+/, "$1…");
}
