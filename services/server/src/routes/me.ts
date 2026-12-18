import { Hono } from "hono";
import { readJson, queryInt } from "../http/body";
import { principal, type AppEnv } from "../http/context";
import { badRequest, notFound } from "../lib/errors";
import {
  deletePushToken,
  listNotifications,
  listPreferences,
  markRead,
  setPreference,
  unreadCount,
  upsertPushToken,
} from "../repositories/notifications";
import { isNotificationKind, NOTIFICATION_KINDS } from "../services/notifications/kinds";

const MAX_TOKEN = 4096;
const PLATFORMS = new Set(["android", "ios", "web"]);

function iso(value: Date | string | null): string | null {
  return value === null ? null : new Date(value).toISOString();
}

/** The signed-in person's own things: phones registered for push, the inbox, push preferences. */
export function meRoutes(): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.post("/push-tokens", async (c) => {
    const who = principal(c);
    const body = await readJson(c, 8 * 1024);
    const token = typeof body.token === "string" ? body.token.trim() : "";
    const platform = typeof body.platform === "string" ? body.platform : "";
    if (!token || token.length > MAX_TOKEN) throw badRequest("token is required");
    if (!PLATFORMS.has(platform)) throw badRequest("platform must be android, ios or web");
    const label = typeof body.label === "string" ? body.label.slice(0, 120) : null;
    await upsertPushToken(c.get("deps").db, {
      token,
      userId: who.userId,
      platform,
      label,
      now: c.get("deps").now(),
    });
    return c.body(null, 204);
  });

  router.delete("/push-tokens", async (c) => {
    const who = principal(c);
    const body = await readJson(c, 8 * 1024);
    const token = typeof body.token === "string" ? body.token.trim() : "";
    if (!token) throw badRequest("token is required");
    await deletePushToken(c.get("deps").db, who.userId, token);
    return c.body(null, 204);
  });

  router.get("/notifications", async (c) => {
    const who = principal(c);
    const before = c.req.query("before");
    if (before !== undefined && !/^\d+$/.test(before)) throw badRequest("before must be an id");
    const rows = await listNotifications(c.get("deps").db, who.userId, {
      before: before ?? null,
      limit: queryInt(c, "limit", 50, 1, 200),
    });
    return c.json(
      rows.map((row) => ({
        id: String(row.id),
        app_id: row.app_id,
        kind: row.kind,
        title: row.title,
        body: row.body,
        data: row.data,
        created_at: iso(row.created_at),
        read_at: iso(row.read_at),
      })),
    );
  });

  router.get("/notifications/unread", async (c) => {
    return c.json({ count: await unreadCount(c.get("deps").db, principal(c).userId) });
  });

  router.post("/notifications/read", async (c) => {
    const who = principal(c);
    const body = await readJson(c, 64 * 1024);
    let ids: string[] | "all";
    if (body.all === true) ids = "all";
    else if (Array.isArray(body.ids) && body.ids.length <= 500)
      ids = body.ids.map(String).filter((id) => /^\d+$/.test(id));
    else throw badRequest("send ids (at most 500) or all: true");
    const updated = await markRead(c.get("deps").db, who.userId, ids, c.get("deps").now());
    return c.json({ updated });
  });

  router.get("/notification-preferences", async (c) => {
    const chosen = new Map(
      (await listPreferences(c.get("deps").db, principal(c).userId)).map((row) => [
        row.kind,
        row.push,
      ]),
    );
    return c.json({
      push_available: c.get("deps").push.enabled,
      kinds: Object.entries(NOTIFICATION_KINDS).map(([kind, rule]) => ({
        kind,
        min_role: rule.minRole,
        push: chosen.get(kind) ?? rule.push,
      })),
    });
  });

  router.put("/notification-preferences/:kind", async (c) => {
    const kind = c.req.param("kind");
    if (!isNotificationKind(kind)) throw notFound("Notification kind");
    const body = await readJson(c, 1024);
    if (typeof body.push !== "boolean") throw badRequest("push must be true or false");
    await setPreference(c.get("deps").db, principal(c).userId, kind, body.push);
    return c.json({ kind, push: body.push });
  });

  return router;
}
