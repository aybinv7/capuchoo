import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { notFound } from "../../lib/errors";
import { listIdentifiers } from "../../repositories/apps";
import { listChannels } from "../../repositories/channels";
import { editApp, type AppEdit } from "../../services/apps/edit-app";
import {
  registerIdentifier,
  requireSpareIdentifier,
  unregisterIdentifier,
} from "../../services/apps/identifiers";
import { appCi } from "../../services/ci";
import { planSharedBuilds } from "../../services/shared-builds";
import { CHANGE, READ, WRITE } from "../annotations";
import { appArg, confirmationArg, reasonArg, whyArg } from "../args";
import { actorOf, appAccess, guarded, iso, type ToolContext } from "../context";
import { describeChannel } from "../describe";
import { CONFIRM_HOW, confirmChange, type Confirmable } from "../gate";

async function configuration(ctx: ToolContext, reference: string) {
  const { app, role } = await appAccess(ctx, reference, "viewer", "Reading the app's settings");
  const [identifiers, channels, ci] = await Promise.all([
    listIdentifiers(ctx.deps.db, app.id),
    listChannels(ctx.deps.db, app.id),
    appCi(ctx.deps, ctx.principal, app.id),
  ]);
  return {
    app: { id: app.id, name: app.name, bundle_id: app.app_id, your_role: role },
    one_build_for_every_channel: {
      on: app.shared_builds_from !== null,
      from_build: app.shared_builds_from,
    },
    delivers_to_production: app.prod_role,
    identifiers: identifiers.map(({ bundle_id, platform, flavour }) => ({
      bundle_id,
      platform,
      flavour,
    })),
    update_signing: { has_key: Boolean(app.public_key), required: app.require_signature },
    ci: {
      provider: ci.provider,
      repository: ci.github?.repository.full_name ?? ci.gitlab?.project ?? null,
      workflow: ci.github?.workflow_path ?? null,
      can_start_runs: ci.can_run,
      last_event_at: iso(ci.github?.last_event_at ?? ci.gitlab?.last_event_at),
    },
    channels: channels.map(describeChannel),
  };
}

interface UpdateArgs extends Confirmable {
  app: string;
  name?: string;
  one_build_for_every_channel?: boolean;
  reason: string;
}

async function update(ctx: ToolContext, args: UpdateArgs) {
  const access = await appAccess(ctx, args.app, "admin", "Editing the app");
  const { app } = access;
  const shared = args.one_build_for_every_channel;
  const edit: AppEdit = {};
  if (args.name !== undefined && args.name !== app.name) edit.name = args.name;
  if (shared !== undefined && shared !== (app.shared_builds_from !== null))
    edit.sharedBuilds = shared;
  if (Object.keys(edit).length === 0) return { done: true, changed: false };

  const apply = async () => {
    const updated = await editApp(ctx.deps, actorOf(ctx, access, args.reason), edit);
    return {
      done: true,
      changed: true,
      name: updated.name,
      one_build_for_every_channel: {
        on: updated.shared_builds_from !== null,
        from_build: updated.shared_builds_from,
      },
    };
  };
  if (edit.sharedBuilds === undefined) return apply();

  const from = await planSharedBuilds(ctx.deps.db, app, edit.sharedBuilds);
  return confirmChange(ctx, {
    action: "update_app",
    subject: { app: app.id, edit, from, reason: args.reason },
    typed: null,
    args,
    preview: () => ({
      action: "edit the app",
      app: app.name,
      ...(edit.name === undefined ? {} : { name: { from: app.name, to: edit.name } }),
      one_build_for_every_channel: edit.sharedBuilds
        ? {
            to: true,
            from_build: from,
            effect: `Builds are counted together from number ${from}, and one tested on dev can be promoted to staging and prod. Builds made before it stay where they are. A native build for dev must then be signed with production's key.`,
          }
        : {
            to: false,
            effect:
              "Each channel takes only builds of its own flavour again, so nothing more can be promoted. What the channels serve now stays served.",
          },
      reason: args.reason,
    }),
    apply,
  });
}

const bundleIdArg = z
  .string()
  .min(3)
  .max(255)
  .describe("The application id, such as com.acme.fieldsales.next.");

async function dropIdentifier(
  ctx: ToolContext,
  args: Confirmable & { app: string; bundle_id: string; reason: string },
) {
  const access = await appAccess(ctx, args.app, "admin", "Removing an identifier");
  const actor = actorOf(ctx, access, args.reason);
  requireSpareIdentifier(actor, args.bundle_id);
  const known = (await listIdentifiers(ctx.deps.db, access.app.id)).find(
    (row) => row.bundle_id === args.bundle_id,
  );
  if (!known) throw notFound("Identifier");
  return confirmChange(ctx, {
    action: "remove_identifier",
    subject: { app: access.app.id, identifier: known.id, reason: args.reason },
    typed: null,
    args,
    preview: () => ({
      action: "remove an identifier",
      app: access.app.name,
      bundle_id: known.bundle_id,
      flavour: known.flavour,
      effect: "Installed apps with this application id get no more updates until it is added back.",
      reason: args.reason,
    }),
    apply: async () => {
      await unregisterIdentifier(ctx.deps, actor, known.bundle_id);
      return { done: true, removed: known.bundle_id };
    },
  });
}

export function registerAppAdminTools(server: McpServer, ctx: ToolContext) {
  server.registerTool(
    "app_configuration",
    {
      title: "How an app is set up",
      description:
        "An app's own settings: whether one build serves every channel and from which build number, its application ids, whether updates must be signed, the repository its pipelines run in, and every channel with its switches. Remote settings, which the installed app reads, are in list_settings.",
      inputSchema: { app: appArg },
      annotations: READ,
    },
    guarded(ctx, "app_configuration", (args: { app: string }) => configuration(ctx, args.app)),
  );

  server.registerTool(
    "update_app",
    {
      title: "Change an app's settings",
      description: `Renames an app, or turns "one build for every channel" on or off: on, a build tested on dev is promoted to staging and prod instead of being built again. Refused while an application id belongs to one flavour. A new name is saved at once; for the other: ${CONFIRM_HOW} Needs the admin role.`,
      inputSchema: {
        app: appArg,
        name: z.string().trim().min(1).max(120).optional(),
        one_build_for_every_channel: z.boolean().optional(),
        reason: reasonArg,
        confirmation: confirmationArg,
      },
      annotations: CHANGE,
    },
    guarded(ctx, "update_app", (args: UpdateArgs) => update(ctx, args)),
  );

  server.registerTool(
    "add_identifier",
    {
      title: "Add an application id",
      description:
        "Lets installed apps with another application id find this app, for every flavour or for one. Needs the admin role.",
      inputSchema: {
        app: appArg,
        bundle_id: bundleIdArg,
        platform: z.enum(["android", "ios", "all"]).default("all"),
        flavour: z
          .enum(["dev", "staging", "prod"])
          .optional()
          .describe(
            "Leave out for every flavour; one that belongs to a flavour is a separate app on a phone.",
          ),
        reason: whyArg,
      },
      annotations: WRITE,
    },
    guarded(
      ctx,
      "add_identifier",
      async (args: {
        app: string;
        bundle_id: string;
        platform: "android" | "ios" | "all";
        flavour?: "dev" | "staging" | "prod";
        reason?: string;
      }) => {
        const access = await appAccess(ctx, args.app, "admin", "Registering an identifier");
        const row = await registerIdentifier(ctx.deps, actorOf(ctx, access, args.reason), {
          bundleId: args.bundle_id,
          platform: args.platform,
          flavour: args.flavour ?? null,
        });
        const { bundle_id, platform, flavour } = row;
        return { done: true, identifier: { bundle_id, platform, flavour } };
      },
    ),
  );

  server.registerTool(
    "remove_identifier",
    {
      title: "Remove an application id",
      description: `Takes an application id away from an app; the one it was created with stays. Needs the admin role. ${CONFIRM_HOW}`,
      inputSchema: {
        app: appArg,
        bundle_id: bundleIdArg,
        reason: reasonArg,
        confirmation: confirmationArg,
      },
      annotations: CHANGE,
    },
    guarded(
      ctx,
      "remove_identifier",
      (args: Confirmable & { app: string; bundle_id: string; reason: string }) =>
        dropIdentifier(ctx, args),
    ),
  );
}
