import { SETTING_KINDS, SETTING_LIMITS, type SettingKind, type SettingValue } from "@capuchoo/core";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { AppAccess } from "../../access/app-access";
import { serializeSetting, serializeSettingChange } from "../../http/setting-serializers";
import { badRequest, notFound } from "../../lib/errors";
import { findAppSetting, listAppSettings, settingHistory } from "../../repositories/app-settings";
import { listChannels } from "../../repositories/channels";
import { channelHealth } from "../../repositories/device-events";
import { changeSetting, requireSettingRole } from "../../services/app-settings/change-setting";
import type { SettingChange, SettingPlan } from "../../services/app-settings/change.types";
import { planSettingChange } from "../../services/app-settings/plan-change";
import { appArg, confirmationArg, reasonArg } from "../args";
import { appAccess, guarded, type ToolContext } from "../context";
import { CONFIRM_HOW, CONFIRM_NEXT, confirmationGate, type Confirmable } from "../gate";

const READ = { readOnlyHint: true, openWorldHint: false } as const;
const CHANGE = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const keyArg = z.string().min(1).max(128).describe("The setting's key, such as momentsPerDay.");
const valueArg = z.union([z.boolean(), z.number(), z.string().max(SETTING_LIMITS.text)]);
const descriptionArg = z
  .string()
  .max(SETTING_LIMITS.description)
  .describe("What it changes in the app, in a sentence for whoever finds it later.");
const limitArg = (which: string) => z.number().int().nullable().optional().describe(which);
const choicesArg = z
  .array(z.string().max(SETTING_LIMITS.choice))
  .max(SETTING_LIMITS.choices)
  .optional()
  .describe("For a choice: every value it may have.");
const confirmNameArg = z
  .string()
  .max(100)
  .optional()
  .describe("When production is served something else: the words the preview asks for, typed out.");

const confirmInput = {
  reason: reasonArg,
  confirmation: confirmationArg,
  confirm_channel_name: confirmNameArg,
};

interface Proposal extends Confirmable {
  app: string;
  reason: string;
}

async function reachOf(ctx: ToolContext, access: AppAccess, plan: SettingPlan) {
  const [channels, health] = await Promise.all([
    listChannels(ctx.deps.db, access.app.id),
    channelHealth(ctx.deps.db, access.app.id, ctx.deps.now()),
  ]);
  const devices = new Map(health.map((row) => [row.channel_id, row.devices]));
  return plan.effects.map((effect) => {
    const channel = channels.find(({ name }) => name === effect.channel);
    return { ...effect, devices: (channel && devices.get(channel.id)) ?? 0 };
  });
}

/** Previews a change, then makes it once it comes back confirmed. */
async function propose(
  ctx: ToolContext,
  tool: string,
  args: Proposal,
  read: (access: AppAccess) => Promise<SettingChange>,
) {
  const access = await appAccess(ctx, args.app, "developer", "Changing a setting");
  const change = await read(access);
  const plan = await planSettingChange(ctx.deps.db, access.app.id, change);
  requireSettingRole(access, plan);
  if (!plan.changes) return { done: true, changed: false, setting: change.key };
  const step = confirmationGate(
    ctx,
    tool,
    { app: access.app.id, change, revision: plan.revision, reason: args.reason },
    plan.phrase,
    args,
  );
  if (!step.proceed) {
    return {
      preview: {
        action: plan.audit.action,
        ...plan.audit.details,
        channels_changed: await reachOf(ctx, access, plan),
        note: "Devices take it the next time they ask, usually when the app opens. Null means the app uses its own built-in value.",
        reason: args.reason,
        needs_channel_name: plan.phrase,
      },
      confirmation: step.confirmation.token,
      expires_at: step.confirmation.expires_at,
      next: CONFIRM_NEXT,
    };
  }
  await changeSetting(
    ctx.deps,
    {
      access,
      principal: ctx.principal,
      ip: ctx.ip,
      auditDetails: { reason: args.reason, via: "mcp" },
    },
    change,
    { revision: plan.revision, confirm: args.confirm_channel_name ?? null },
  );
  const setting = await findAppSetting(ctx.deps.db, access.app.id, change.key);
  return { done: true, changed: true, setting: setting ? serializeSetting(setting) : null };
}

interface Definition extends Proposal {
  key: string;
  kind?: SettingKind;
  description?: string;
  minimum?: number | null;
  maximum?: number | null;
  choices?: string[];
  default?: SettingValue;
}

async function definition(
  ctx: ToolContext,
  access: AppAccess,
  args: Definition,
): Promise<SettingChange> {
  const { key, kind, description, minimum, maximum, choices } = args;
  const existing = await findAppSetting(ctx.deps.db, access.app.id, key);
  if (existing) {
    if (kind !== undefined && kind !== existing.kind)
      throw badRequest(`"${key}" is ${existing.kind} and stays so; add another key instead.`);
    if (args.default !== undefined)
      throw badRequest(`"${key}" exists; change its default with set_setting.`);
    return { type: "edit", key, patch: { description, minimum, maximum, choices } };
  }
  if (kind === undefined || args.default === undefined)
    throw badRequest("A new setting needs `kind` and `default`.");
  return {
    type: "create",
    key,
    kind,
    description: description ?? "",
    minimum: minimum ?? null,
    maximum: maximum ?? null,
    choices: choices ?? null,
    value: args.default,
  };
}

export function registerSettingTools(server: McpServer, ctx: ToolContext) {
  server.registerTool(
    "list_settings",
    {
      title: "List an app's remote settings",
      description:
        "The settings the app reads from Capuchoo while it runs: what each one does, what it may be, the app's default and the channels that have their own value. With `key`, that one setting and who changed it, from what to what.",
      inputSchema: { app: appArg, key: keyArg.optional() },
      annotations: READ,
    },
    guarded(ctx, "list_settings", async (args: { app: string; key?: string }) => {
      const { app } = await appAccess(ctx, args.app, "viewer", "Reading settings");
      const { db } = ctx.deps;
      if (args.key !== undefined) {
        const setting = await findAppSetting(db, app.id, args.key);
        if (!setting) throw notFound("Setting");
        const history = await settingHistory(db, app.id, setting.id, 20);
        return { setting: serializeSetting(setting), history: history.map(serializeSettingChange) };
      }
      const [settings, channels] = await Promise.all([
        listAppSettings(db, app.id),
        listChannels(db, app.id),
      ]);
      return {
        settings: settings.map(serializeSetting),
        channels: channels.map(({ name, environment }) => ({ name, environment })),
      };
    }),
  );

  server.registerTool(
    "set_setting",
    {
      title: "Change a remote setting",
      description: `Changes what installed apps are served for one setting, without a release: the app's default, or one channel's own value. Leave \`channel\` out for the default; leave \`value\` out to take a channel's own value away, so it follows the default again. ${CONFIRM_HOW}`,
      inputSchema: {
        app: appArg,
        key: keyArg,
        channel: z
          .string()
          .max(100)
          .optional()
          .describe("The channel's name. Without it, the default for every channel changes."),
        value: valueArg.optional().describe("The new value, of the setting's own kind."),
        ...confirmInput,
      },
      annotations: CHANGE,
    },
    guarded(
      ctx,
      "set_setting",
      (args: Proposal & { key: string; channel?: string; value?: SettingValue }) =>
        propose(ctx, "set_setting", args, () =>
          Promise.resolve({
            type: "value",
            key: args.key,
            channel: args.channel ?? null,
            value: args.value ?? null,
          }),
        ),
    ),
  );

  server.registerTool(
    "define_setting",
    {
      title: "Add or edit a remote setting",
      description: `Adds a setting (\`kind\` and \`default\` are then required), or edits the description, limits or choices of one that exists; its key and kind never change, because installed apps rely on them. An app only acts on a setting its code reads. Needs the admin role. ${CONFIRM_HOW}`,
      inputSchema: {
        app: appArg,
        key: keyArg,
        kind: z.enum(SETTING_KINDS).optional().describe("Only for a new setting."),
        description: descriptionArg.optional(),
        minimum: limitArg("For an integer: the least it may be; null removes the limit."),
        maximum: limitArg("For an integer: the most it may be; null removes the limit."),
        choices: choicesArg,
        default: valueArg
          .optional()
          .describe("Only for a new setting: the value every channel starts with."),
        ...confirmInput,
      },
      annotations: CHANGE,
    },
    guarded(ctx, "define_setting", (args: Definition) =>
      propose(ctx, "define_setting", args, (access) => definition(ctx, access, args)),
    ),
  );

  server.registerTool(
    "delete_setting",
    {
      title: "Delete a remote setting",
      description: `Deletes a setting and every value it has; apps go back to the value built into them. Needs the admin role. ${CONFIRM_HOW}`,
      inputSchema: { app: appArg, key: keyArg, ...confirmInput },
      annotations: CHANGE,
    },
    guarded(ctx, "delete_setting", (args: Proposal & { key: string }) =>
      propose(ctx, "delete_setting", args, () =>
        Promise.resolve({ type: "delete", key: args.key }),
      ),
    ),
  );
}
