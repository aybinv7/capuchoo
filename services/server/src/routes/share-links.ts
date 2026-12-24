import {
  SHARE_LINK_LIMITS,
  SHARE_TARGETS,
  isShareDuration,
  type ShareTarget,
} from "@capuchoo/core";
import { Hono } from "hono";
import { requireApp, type AppAccess } from "../access/app-access";
import { hasAppRole, roleToDeliver } from "../access/policy";
import { baseUrl, readJson, requireString } from "../http/body";
import { principal, type AppContext, type AppEnv } from "../http/context";
import { serializeShareLink } from "../http/share-serializers";
import { badRequest } from "../lib/errors";
import { listActiveShareLinks, type ActiveShareLink } from "../repositories/share-links";
import { createShareLink, type ShareRequest } from "../services/share-links/create-link";
import { shareToken } from "../services/share-links/token";
import { turnOffShareLink } from "../services/share-links/turn-off-link";
import { SHARE_PATH } from "./share-page";

const BODY_BYTES = 4 * 1024;

function shareRequest(body: Record<string, unknown>): ShareRequest {
  if (!(SHARE_TARGETS as readonly unknown[]).includes(body.target))
    throw badRequest("target must be channel or build", "invalid_target");
  const days = body.expires_in_days ?? SHARE_LINK_LIMITS.defaultDays;
  if (!isShareDuration(days))
    throw badRequest(
      `expires_in_days must be a whole number from ${SHARE_LINK_LIMITS.minDays} to ${SHARE_LINK_LIMITS.maxDays}`,
      "invalid_duration",
    );
  return { target: body.target as ShareTarget, id: requireString(body.id, "id", 64), days };
}

/** An app's public download links: who can make one, which are open, and turning one off. */
export function shareLinkRoutes(): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  const access = (c: AppContext, action: string) =>
    requireApp(c.get("deps").db, principal(c), c.req.param("id") ?? "", "developer", action);

  const present = (c: AppContext, { app, role }: AppAccess, link: ActiveShareLink) => {
    const environment = link.channel_environment ?? link.flavour;
    const mayShare = environment && hasAppRole(role, roleToDeliver(environment, app.prod_role));
    return serializeShareLink(
      link,
      mayShare
        ? `${baseUrl(c)}${SHARE_PATH}/${shareToken(c.get("deps").config.SECRET_KEY, link.id)}`
        : null,
    );
  };

  router.get("/:id/share-links", async (c) => {
    const allowed = await access(c, "Seeing share links");
    const deps = c.get("deps");
    const links = await listActiveShareLinks(deps.db, allowed.app.id, deps.now());
    return c.json({ links: links.map((link) => present(c, allowed, link)) });
  });

  router.post("/:id/share-links", async (c) => {
    const allowed = await access(c, "Sharing a build");
    const deps = c.get("deps");
    const id = await createShareLink(
      deps,
      { access: allowed, principal: principal(c), ip: c.get("clientIp") },
      shareRequest(await readJson(c, BODY_BYTES)),
    );
    const [link] = await listActiveShareLinks(deps.db, allowed.app.id, deps.now(), id);
    return c.json(present(c, allowed, link!), 201);
  });

  router.delete("/:id/share-links/:link", async (c) => {
    const allowed = await access(c, "Turning off a share link");
    await turnOffShareLink(
      c.get("deps"),
      { access: allowed, principal: principal(c), ip: c.get("clientIp") },
      c.req.param("link"),
    );
    return c.body(null, 204);
  });

  return router;
}
