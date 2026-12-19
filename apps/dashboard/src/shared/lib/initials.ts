/** Up to two letters standing in for a name where there is no picture. */
export function initials(name: string): string {
  return name
    .split(/[\s._-]+/)
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
