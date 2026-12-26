import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Channel } from "../../db/schema";
import { createAppChannel } from "../../services/channels/create-channel";
import {
  editChannel,
  planChannelEdit,
  type ChannelEdit,
} from "../../services/channels/edit-channel";
import { removeChannel, requireRemovableChannel } from "../../services/channels/remove-channel";
import { currentOf } from "../../services/delivery";
import { CHANGE, WRITE } from "../annotations";
import {
  appArg,
  channelArg,
  channelNameArg,
  confirmationArg,
  optionalApp,
  reasonArg,
  whyArg,
} from "../args";
import { devicesOn, productionName } from "../channel-move";
import { actorOf, appAccess, guarded, resolveChannel, type ToolContext } from "../context";
import { describeChannel } from "../describe";
import { CONFIRM_HOW, confirmChange, type Confirmable } from "../gate";

const nameArg = z
  .string()
  .min(1)
  .max(64)
  .describe("Letters, digits, . _ - and starting with a letter or digit.");

const switches = {
  public: z
    .boolean()
    .optional()
    .describe("Whether the app may show this channel in its own list of channels."),
  android_enabled: z
    .boolean()
    .optional()
    .describe("Serve Android phones; off, they get no update at all."),
  ios_enabled: z.boolean().optional().describe("Serve iPhones; off, they get no update at all."),
  allow_dev: z.boolean().optional().describe("Serve phones that run a debug build of the app."),
  allow_emulator: z.boolean().optional().describe("Serve emulators and simulators."),
  allow_device_self_set: z
    .boolean()
    .optional()
    .describe("Let a phone put itself on this channel from inside the app."),
};
type SwitchArgs = { [name in keyof typeof switches]?: boolean };

interface CreateArgs {
  app: string;
  name: string;
  environment?: "dev" | "staging" | "prod";
  follows?: string;
  public: boolean;
  allow_device_self_set: boolean;
  reason?: string;
}

async function create(ctx: ToolContext, args: CreateArgs) {
  const access = await appAccess(ctx, args.app, "admin", "Creating a channel");
  const channel = await createAppChannel(ctx.deps, actorOf(ctx, access, args.reason), {
    name: args.name,
    kind: args.follows === undefined ? "release" : "client",
    environment: args.environment,
    ...(args.follows === undefined ? {} : { base: args.follows }),
    isPublic: args.public,
    allowDeviceSelfSet: args.allow_device_self_set,
  });
  return { done: true, channel: describeChannel(channel) };
}

interface UpdateArgs extends Confirmable, SwitchArgs {
  app?: string;
  channel: string;
  name?: string;
  reason: string;
}

const editOf = ({ name, public: isPublic, ...args }: UpdateArgs): ChannelEdit => ({
  name,
  is_public: isPublic,
  android_enabled: args.android_enabled,
  ios_enabled: args.ios_enabled,
  allow_dev: args.allow_dev,
  allow_emulator: args.allow_emulator,
  allow_device_self_set: args.allow_device_self_set,
});

const argumentNames: Record<string, string> = { is_public: "public" };

async function update(ctx: ToolContext, args: UpdateArgs) {
  const { access, channel } = await resolveChannel(ctx, args, "admin", "Editing a channel");
  const edit = editOf(args);
  const patch = await planChannelEdit(ctx.deps.db, channel, edit);
  const changed = Object.keys(patch) as Array<keyof typeof patch & keyof Channel>;
  if (changed.length === 0)
    return { done: true, changed: false, channel: describeChannel(channel) };
  return confirmChange(ctx, {
    action: "update_channel",
    subject: {
      channel: channel.id,
      from: Object.fromEntries(changed.map((field) => [field, channel[field]])),
      to: patch,
      reason: args.reason,
    },
    typed: productionName(channel),
    args,
    preview: async () => ({
      action: "edit",
      channel: channel.name,
      environment: channel.environment,
      changes: changed.map((field) => ({
        what: argumentNames[field] ?? field,
        from: channel[field],
        to: patch[field],
      })),
      reach: await devicesOn(ctx, access, channel),
      ...(patch.name === undefined
        ? {}
        : {
            warning: `Installed apps and CI that name the channel "${channel.name}" no longer find it.`,
          }),
      reason: args.reason,
    }),
    apply: async () => ({
      done: true,
      changed: true,
      channel: describeChannel(
        await editChannel(ctx.deps, actorOf(ctx, access, args.reason), channel, edit),
      ),
    }),
  });
}

async function remove(
  ctx: ToolContext,
  args: Confirmable & { app?: string; channel: string; reason: string },
) {
  const { access, channel } = await resolveChannel(ctx, args, "admin", "Deleting a channel");
  await requireRemovableChannel(ctx.deps.db, channel);
  return confirmChange(ctx, {
    action: "delete_channel",
    subject: { channel: channel.id, reason: args.reason },
    typed: channel.name,
    args,
    preview: async () => {
      const [serving, reach] = await Promise.all([
        currentOf(ctx.deps, channel),
        devicesOn(ctx, access, channel),
      ]);
      return {
        action: "delete",
        channel: channel.name,
        environment: channel.environment,
        effect:
          "Its phones stop getting updates from it. Its history and its own setting values are deleted for good; its releases stay.",
        serving: {
          ota: serving.bundle?.version_name ?? null,
          native: serving.native?.version_name ?? null,
        },
        reach,
        reason: args.reason,
      };
    },
    apply: async () => {
      await removeChannel(ctx.deps, actorOf(ctx, access, args.reason), channel);
      return { done: true, deleted: channel.name };
    },
  });
}

export function registerChannelAdminTools(server: McpServer, ctx: ToolContext) {
  server.registerTool(
    "create_channel",
    {
      title: "Create a channel",
      description:
        "Adds an empty channel to an app: a release channel of an environment, or, with `follows`, a client channel that only takes what its base channel served. It serves nothing until something is delivered or promoted to it, so it is made at once. Needs the admin role.",
      inputSchema: {
        app: appArg,
        name: nameArg,
        environment: z
          .enum(["dev", "staging", "prod"])
          .optional()
          .describe("For a release channel; a client channel takes its base's."),
        follows: z
          .string()
          .max(100)
          .optional()
          .describe("For a client channel: the release channel it follows, by id or name."),
        public: switches.public.default(false),
        allow_device_self_set: switches.allow_device_self_set.default(false),
        reason: whyArg,
      },
      annotations: WRITE,
    },
    guarded(ctx, "create_channel", (args: CreateArgs) => create(ctx, args)),
  );

  server.registerTool(
    "update_channel",
    {
      title: "Change a channel's switches or name",
      description: `Turns a channel's switches on or off, or renames it; only what is given changes. Needs the admin role. What it serves is moved with deliver_release, promote_release and rollback_channel, and stopped with pause_channel. ${CONFIRM_HOW}`,
      inputSchema: {
        app: optionalApp,
        channel: channelArg,
        name: nameArg.optional(),
        ...switches,
        reason: reasonArg,
        confirmation: confirmationArg,
        confirm_channel_name: channelNameArg,
      },
      annotations: CHANGE,
    },
    guarded(ctx, "update_channel", (args: UpdateArgs) => update(ctx, args)),
  );

  server.registerTool(
    "delete_channel",
    {
      title: "Delete a channel",
      description: `Deletes a channel for good, with its history. Refused while client channels follow it. Needs the admin role, and \`confirm_channel_name\` whatever its environment. ${CONFIRM_HOW}`,
      inputSchema: {
        app: optionalApp,
        channel: channelArg,
        reason: reasonArg,
        confirmation: confirmationArg,
        confirm_channel_name: z
          .string()
          .max(100)
          .optional()
          .describe("The channel's name typed out, for any channel."),
      },
      annotations: CHANGE,
    },
    guarded(
      ctx,
      "delete_channel",
      (args: Confirmable & { app?: string; channel: string; reason: string }) => remove(ctx, args),
    ),
  );
}
