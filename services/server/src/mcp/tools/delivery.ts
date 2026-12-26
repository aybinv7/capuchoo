import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { requireDeliverRole, type AppAccess } from "../../access/app-access";
import type { Channel } from "../../db/schema";
import { badRequest, notFound } from "../../lib/errors";
import { findBundleByVersion, findNativeByCode } from "../../repositories/artefacts";
import { setChannelPaused, type Artefact } from "../../services/delivery";
import { channelArg, channelNameArg, confirmationArg, optionalApp, reasonArg } from "../args";
import { devicesOn, moveChannel, productionName } from "../channel-move";
import { guarded, resolveChannel, type ToolContext } from "../context";
import { CONFIRM_HOW, CONFIRM_NEXT, confirmationGate, type Confirmable } from "../gate";

const MOVE = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: false,
} as const;

async function artefactsFor(
  ctx: ToolContext,
  access: AppAccess,
  channel: Channel,
  args: { version?: string; version_code?: number; platform: string },
): Promise<Artefact[]> {
  const artefacts: Artefact[] = [];
  if (args.version_code !== undefined) {
    const row = await findNativeByCode(
      ctx.deps.db,
      access.app.id,
      args.platform,
      channel.environment,
      args.version_code,
    );
    if (!row) throw notFound(`Native build ${args.version_code} for ${channel.environment}`);
    artefacts.push({ kind: "native", row });
  }
  if (args.version) {
    const row = await findBundleByVersion(ctx.deps.db, access.app.id, args.platform, args.version);
    if (!row) throw notFound(`Bundle ${args.version}`);
    artefacts.push({ kind: "ota", row });
  }
  if (artefacts.length === 0)
    throw badRequest(
      "Name what to deliver: `version` for a web bundle, `version_code` for a native build, or both.",
    );
  return artefacts;
}

interface MoveArgs extends Confirmable {
  app?: string;
  channel: string;
  version?: string;
  version_code?: number;
  platform: "android" | "ios";
  reason: string;
}

async function move(
  ctx: ToolContext,
  action: "deliver_release" | "rollback_channel",
  args: MoveArgs,
) {
  const rollback = action === "rollback_channel";
  const { access, channel } = await resolveChannel(
    ctx,
    args,
    "developer",
    rollback ? "Rolling back" : "Delivering",
  );
  requireDeliverRole(access, channel.environment, rollback ? "Rolling back" : "Delivering");
  const artefacts = await artefactsFor(ctx, access, channel, args);
  return moveChannel(ctx, { action, access, channel, artefacts, rollback, args });
}

async function pause(
  ctx: ToolContext,
  paused: boolean,
  args: Confirmable & { app?: string; channel: string; reason: string },
) {
  const action = paused ? "pause_channel" : "resume_channel";
  const { access, channel } = await resolveChannel(
    ctx,
    args,
    "developer",
    paused ? "Pausing" : "Resuming",
  );
  requireDeliverRole(access, channel.environment, paused ? "Pausing" : "Resuming");
  if (channel.paused === paused)
    return { done: true, channel: channel.name, paused, changed: false };
  const step = confirmationGate(
    ctx,
    action,
    { channel: channel.id, paused, reason: args.reason },
    productionName(channel),
    args,
  );
  if (!step.proceed) {
    return {
      preview: {
        action: paused ? "pause" : "resume",
        channel: channel.name,
        environment: channel.environment,
        effect: paused
          ? "Devices on this channel stop receiving updates until it is resumed."
          : "Devices on this channel get its current release again on their next check.",
        reach: await devicesOn(ctx, access, channel),
        reason: args.reason,
        needs_channel_name: channel.environment === "prod",
      },
      confirmation: step.confirmation.token,
      expires_at: step.confirmation.expires_at,
      next: CONFIRM_NEXT,
    };
  }
  const updated = await setChannelPaused(ctx.deps, {
    access,
    principal: ctx.principal,
    channel,
    paused,
    reason: args.reason,
    ip: ctx.ip,
  });
  return { done: true, channel: updated.name, paused: updated.paused, changed: true };
}

const moveInput = {
  app: optionalApp,
  channel: channelArg,
  version: z.string().max(50).optional().describe("The web bundle's version, e.g. 1.9.2."),
  version_code: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe("The native build's version code, e.g. 190."),
  platform: z.enum(["android", "ios"]).default("android"),
  reason: reasonArg,
  confirmation: confirmationArg,
  confirm_channel_name: channelNameArg,
};

const pauseInput = {
  app: optionalApp,
  channel: channelArg,
  reason: reasonArg,
  confirmation: confirmationArg,
  confirm_channel_name: channelNameArg,
};

export function registerDeliveryTools(server: McpServer, ctx: ToolContext) {
  server.registerTool(
    "deliver_release",
    {
      title: "Deliver a release to a channel",
      description: `Points a channel at a web bundle, a native build, or both, so its devices take it on their next check. The server applies every guard the dashboard does: flavour, native gate, a client channel only taking what its base served, no downgrade without a rollback, and the production role. ${CONFIRM_HOW}`,
      inputSchema: moveInput,
      annotations: MOVE,
    },
    guarded(ctx, "deliver_release", (args: MoveArgs) => move(ctx, "deliver_release", args)),
  );

  server.registerTool(
    "rollback_channel",
    {
      title: "Roll a channel back",
      description: `Points a channel back at an earlier web bundle or native build, which devices then install even though it is older. ${CONFIRM_HOW}`,
      inputSchema: moveInput,
      annotations: MOVE,
    },
    guarded(ctx, "rollback_channel", (args: MoveArgs) => move(ctx, "rollback_channel", args)),
  );

  server.registerTool(
    "pause_channel",
    {
      title: "Pause a channel",
      description: `Stops a channel from serving updates, for example while a bad release is investigated. ${CONFIRM_HOW}`,
      inputSchema: pauseInput,
      annotations: MOVE,
    },
    guarded(
      ctx,
      "pause_channel",
      (args: Confirmable & { app?: string; channel: string; reason: string }) =>
        pause(ctx, true, args),
    ),
  );

  server.registerTool(
    "resume_channel",
    {
      title: "Resume a channel",
      description: `Lets a paused channel serve its current release again. ${CONFIRM_HOW}`,
      inputSchema: pauseInput,
      annotations: MOVE,
    },
    guarded(
      ctx,
      "resume_channel",
      (args: Confirmable & { app?: string; channel: string; reason: string }) =>
        pause(ctx, false, args),
    ),
  );
}
