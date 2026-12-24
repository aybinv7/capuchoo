/** Whether an `If-None-Match` header names this ETag; a proxy may have marked it weak. */
export function namesEtag(header: string | undefined, etag: string): boolean {
  return (header ?? "")
    .split(",")
    .map((tag) => tag.trim().replace(/^W\//, ""))
    .some((tag) => tag === etag || tag === "*");
}
