import type { AppAccess } from "../access/app-access";
import type { ChangeActor } from "../services/change-actor";
import { principal, type AppContext } from "./context";

/** The caller of a route, as whoever makes the change. */
export const actorOf = (c: AppContext, access: AppAccess): ChangeActor => ({
  access,
  principal: principal(c),
  ip: c.get("clientIp"),
});
