import { isSettingKind, type AppRole, type SettingValue } from "@capuchoo/core";
import { Hono } from "hono";
import { requireApp } from "../access/app-access";
import { queryInt, readJson, requireString } from "../http/body";
import { principal, type AppContext, type AppEnv } from "../http/context";
import { serializeSetting, serializeSettingChange } from "../http/setting-serializers";
import { badRequest, notFound } from "../lib/errors";
import { listAppConfig } from "../repositories/app-config";
import { findAppSetting, listAppSettings, settingHistory } from "../repositories/app-settings";
import { changeSetting } from "../services/app-settings/change-setting";
import type { SettingChange } from "../services/app-settings/change.types";

const BODY_BYTES = 32 * 1024;

type Body = Record<string, unknown>;

function limit(value: unknown, name: string): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number") throw badRequest(`${name} must be a number`);
  return value;
}

function choices(value: unknown): string[] | null {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value) || value.some((choice) => typeof choice !== "string"))
    throw badRequest("choices must be a list of texts");
  return value as string[];
}

function settingValue(value: unknown): SettingValue {
  if (typeof value === "boolean" || typeof value === "number" || typeof value === "string")
    return value;
  throw badRequest("value must be true or false, a number or a text", "invalid_value");
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function creation(body: Body): SettingChange {
  if (!isSettingKind(body.kind))
    throw badRequest("kind must be boolean, integer, choice or text", "invalid_setting");
  return {
    type: "create",
    key: requireString(body.key, "key", 128),
    kind: body.kind,
    description: text(body.description),
    minimum: body.kind === "integer" ? limit(body.minimum, "minimum") : null,
    maximum: body.kind === "integer" ? limit(body.maximum, "maximum") : null,
    choices: body.kind === "choice" ? choices(body.choices) : null,
    value: settingValue(body.value),
  };
}

function edition(key: string, body: Body): SettingChange {
  return {
    type: "edit",
    key,
    patch: {
      ...(body.description === undefined ? {} : { description: text(body.description) }),
      ...(body.minimum === undefined ? {} : { minimum: limit(body.minimum, "minimum") }),
      ...(body.maximum === undefined ? {} : { maximum: limit(body.maximum, "maximum") }),
      ...(body.choices === undefined ? {} : { choices: choices(body.choices) }),
    },
  };
}

function valueChange(key: string, body: Body): SettingChange {
  return {
    type: "value",
    key,
    channel: typeof body.channel === "string" && body.channel ? body.channel : null,
    value: body.value === null ? null : settingValue(body.value),
  };
}

function revisionOf(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value))
    throw badRequest("revision is required: the one the change was made from");
  return value;
}

/** An app's typed remote settings: what they are, what each channel is served, and who changed it. */
export function appSettingRoutes(): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  const access = (c: AppContext, minimum: AppRole, action: string) =>
    requireApp(c.get("deps").db, principal(c), c.req.param("id") ?? "", minimum, action);

  const changing =
    (read: (key: string, body: Body) => { change: SettingChange; revision: number | null }) =>
    async (c: AppContext) => {
      const deps = c.get("deps");
      const allowed = await access(c, "developer", "Changing a setting");
      const body: Body =
        c.req.method === "DELETE"
          ? { revision: Number(c.req.query("revision")), confirm: c.req.query("confirm") }
          : await readJson(c, BODY_BYTES);
      const { change, revision } = read(c.req.param("key") ?? "", body);
      await changeSetting(
        deps,
        { access: allowed, principal: principal(c), ip: c.get("clientIp") },
        change,
        { revision, confirm: typeof body.confirm === "string" ? body.confirm : null },
      );
      const setting = await findAppSetting(deps.db, allowed.app.id, change.key);
      return setting ? c.json(serializeSetting(setting)) : c.body(null, 204);
    };

  router.get("/:id/settings", async (c) => {
    const { app } = await access(c, "viewer", "Reading settings");
    const { db } = c.get("deps");
    const [settings, entries] = await Promise.all([
      listAppSettings(db, app.id),
      listAppConfig(db, app.id),
    ]);
    const typed = new Set(settings.map((setting) => setting.key));
    return c.json({
      settings: settings.map(serializeSetting),
      untyped: entries.filter((entry) => !typed.has(entry.key)),
    });
  });

  router.post(
    "/:id/settings",
    changing((_key, body) => ({ change: creation(body), revision: null })),
  );
  router.patch(
    "/:id/settings/:key",
    changing((key, body) => ({ change: edition(key, body), revision: revisionOf(body.revision) })),
  );
  router.put(
    "/:id/settings/:key/value",
    changing((key, body) => ({
      change: valueChange(key, body),
      revision: revisionOf(body.revision),
    })),
  );
  router.delete(
    "/:id/settings/:key",
    changing((key, body) => ({
      change: { type: "delete", key },
      revision: revisionOf(body.revision),
    })),
  );

  router.get("/:id/settings/:key/history", async (c) => {
    const { app } = await access(c, "viewer", "Reading a setting's history");
    const { db } = c.get("deps");
    const setting = await findAppSetting(db, app.id, c.req.param("key"));
    if (!setting) throw notFound("Setting");
    const rows = await settingHistory(db, app.id, setting.id, queryInt(c, "limit", 20, 1, 100));
    return c.json(rows.map(serializeSettingChange));
  });

  return router;
}
