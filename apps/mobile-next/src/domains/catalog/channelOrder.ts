import type { Environment } from "@/shared/database/schema";
import type { Channel } from "./catalog.repository";

const ORDER: Record<Environment | "none", number> = { prod: 0, staging: 1, dev: 2, none: 3 };

/** Production first, then staging and dev; a client's own channels after the release ones. */
export function byImportance(a: Channel, b: Channel): number {
  return (
    Number(a.kind === "client") - Number(b.kind === "client") ||
    ORDER[a.environment ?? "none"] - ORDER[b.environment ?? "none"] ||
    a.name.localeCompare(b.name)
  );
}
