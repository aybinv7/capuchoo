import { roleRank, type AppRole } from "@capuchoo/core";

export type DeliverBlock = "role" | "prodRole";

/** Why this role may not change what a channel serves, by the server's own rule; null when it may. */
export function deliverBlock(
  role: AppRole,
  prodRole: AppRole,
  production: boolean,
): DeliverBlock | null {
  if (roleRank(role) < roleRank("developer")) return "role";
  return production && roleRank(role) < roleRank(prodRole) ? "prodRole" : null;
}
