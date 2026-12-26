import type { App } from "../../db/schema";
import type { Deps } from "../../http/context";
import { updateApp } from "../../repositories/apps";
import { replaceAppIconWithUrl } from "../app-icons";
import { auditChange, type ChangeActor } from "../change-actor";
import { setSharedBuilds } from "../shared-builds";

export interface AppEdit {
  name?: string;
  prod_role?: App["prod_role"];
  /** An address checked by `parseExternalIconUrl`; null takes the icon away. */
  iconUrl?: string | null;
  sharedBuilds?: boolean;
}

/** Changes an app's own settings. */
export async function editApp(deps: Deps, actor: ChangeActor, edit: AppEdit): Promise<App> {
  const { id } = actor.access.app;
  const { iconUrl, sharedBuilds, ...patch } = edit;
  const numbering =
    sharedBuilds === undefined ? undefined : await setSharedBuilds(deps.db, id, sharedBuilds);
  let app = await updateApp(deps.db, id, patch);
  if (iconUrl !== undefined) app = await replaceAppIconWithUrl(deps, id, iconUrl);
  await auditChange(deps.db, actor, {
    action: "app.update",
    targetType: "app",
    targetId: id,
    details: {
      ...patch,
      ...(iconUrl === undefined ? {} : { icon_url: iconUrl }),
      ...(numbering
        ? { shared_builds: sharedBuilds, shared_builds_from: numbering.shared_builds_from }
        : {}),
    },
  });
  deps.cache.invalidate("identity");
  if (numbering) deps.cache.invalidate(`app:${id}`);
  return app;
}
