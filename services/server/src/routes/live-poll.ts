import { Hono } from "hono";
import { requireApp } from "../access/app-access";
import { queryInt } from "../http/body";
import { principal, type AppEnv } from "../http/context";
import { HUB_EVENT_TYPES, type HubEventType } from "../services/event-hub";

const MAX_WAIT_S = 25;

/** The event types a client asked for, or null for all; a type this server lacks is left out. */
function wantedTypes(raw: string | undefined): readonly HubEventType[] | null {
  if (raw === undefined) return null;
  const names = new Set(raw.split(","));
  return HUB_EVENT_TYPES.filter((type) => names.has(type));
}

/**
 * The app's live events as a long poll, for clients behind a proxy that buffers a stream until
 * it ends. Answers at once when events are waiting, else holds up to `wait` seconds. With `types`
 * only those events are answered with or waited for, so a phone following an app's builds is not
 * woken by every device of the fleet checking in.
 */
export function livePollRoutes(): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/apps/:id/poll", async (c) => {
    const deps = c.get("deps");
    const access = await requireApp(
      deps.db,
      principal(c),
      c.req.param("id"),
      "viewer",
      "Watching the app",
    );
    c.header("cache-control", "no-store");
    const raw = c.req.query("after");
    const backlog = deps.hub.backlog;
    if (raw === undefined || !/^\d{1,15}$/.test(raw))
      return c.json({ cursor: String(backlog.cursor), events: [], reset: raw !== undefined });

    const after = Number(raw);
    const types = wantedTypes(c.req.query("types"));
    const read = () => {
      const found = backlog.after(access.app.id, after);
      if (!types) return found;
      return { ...found, events: found.events.filter((event) => types.includes(event.type)) };
    };
    let page = read();
    if (page.events.length === 0 && !page.reset) {
      const wait = queryInt(c, "wait", MAX_WAIT_S, 0, MAX_WAIT_S);
      if (wait > 0) {
        const { signal } = c.req.raw;
        if (types) await deps.hub.waitFor(access.app.id, types, wait * 1000, signal);
        else await backlog.wait(access.app.id, wait * 1000, signal);
        page = read();
      }
    }
    return c.json({
      cursor: String(page.cursor),
      reset: page.reset,
      events: page.events.map((event) => ({ type: event.type, data: event.data })),
    });
  });

  return router;
}
