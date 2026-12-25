import type { Integration } from "../db/schema";
import type { Deps } from "../http/context";
import { appsLastDeployedByCi, appsWithRun } from "../repositories/run-apps";

/**
 * Which of the apps linked to a workflow a run is for. GitHub does not say, and a workflow several
 * apps share only names one when its deploy step reports, minutes in - too late to show a run as it
 * starts, and never for a run that fails before deploying. So a run belongs to the apps already
 * known to have it, otherwise to those the workflow last deployed, otherwise to all of them.
 */
export async function runOwners<T extends { integration: Integration }>(
  deps: Deps,
  linked: readonly T[],
  runId: string,
): Promise<readonly T[]> {
  if (linked.length < 2) return linked;
  const appIds = linked.map((target) => target.integration.app_id);
  const known = await appsWithRun(deps.db, appIds, "github", runId);
  const owners = known.size > 0 ? known : await appsLastDeployedByCi(deps.db, appIds, "github");
  return owners.size > 0
    ? linked.filter((target) => owners.has(target.integration.app_id))
    : linked;
}
