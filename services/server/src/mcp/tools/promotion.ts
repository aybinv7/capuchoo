import { promotedPointers, promotionTargets } from "@capuchoo/core";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { requireDeliverRole } from "../../access/app-access";
import type { Channel } from "../../db/schema";
import { badRequest, notFound } from "../../lib/errors";
import { listChannels } from "../../repositories/channels";
import { currentOf, type Artefact } from "../../services/delivery";
import { channelNameArg, confirmationArg, optionalApp, reasonArg } from "../args";
import { moveChannel } from "../channel-move";
import { guarded, resolveChannel, type ToolContext } from "../context";
import { CONFIRM_HOW, type Confirmable } from "../gate";

interface PromoteArgs extends Confirmable {
  app?: string;
  from: string;
  to?: string;
  only?: "ota" | "native";
  reason: string;
}

function targetOf(source: Channel, channels: readonly Channel[], to?: string): Channel {
  if (source.kind === "client")
    throw badRequest(`"${source.name}" is a client channel; nothing is promoted from it.`);
  if (to !== undefined) {
    const named = channels.find((channel) => channel.id === to || channel.name === to);
    if (!named) throw notFound(`Channel "${to}"`);
    if (named.id === source.id) throw badRequest("`to` is the channel being promoted from.");
    if (named.kind === "client")
      throw badRequest(`"${named.name}" is a client channel; use deliver_release for it.`);
    return named;
  }
  const targets = promotionTargets(source.environment, channels);
  if (targets.length === 1) return targets[0]!;
  throw badRequest(
    targets.length === 0
      ? `No release channel comes after "${source.name}" (${source.environment}). Name one with \`to\`.`
      : `More than one channel comes after "${source.name}": ${targets.map((channel) => channel.name).join(", ")}. Name one with \`to\`.`,
  );
}

async function promote(ctx: ToolContext, args: PromoteArgs) {
  const { access, channel: source } = await resolveChannel(
    ctx,
    { app: args.app, channel: args.from },
    "developer",
    "Promoting",
  );
  const target = targetOf(source, await listChannels(ctx.deps.db, access.app.id), args.to);
  requireDeliverRole(access, target.environment, "Promoting");

  const served = await currentOf(ctx.deps, source);
  const pointers = promotedPointers(source, target, args.only ?? "both");
  const artefacts: Artefact[] = [
    ...(pointers.nativeId && served.native
      ? [{ kind: "native" as const, row: served.native }]
      : []),
    ...(pointers.bundleId && served.bundle ? [{ kind: "ota" as const, row: served.bundle }] : []),
  ];
  return moveChannel(ctx, {
    action: "promote_release",
    access,
    channel: target,
    artefacts,
    rollback: false,
    from: source,
    args,
  });
}

export function registerPromotionTools(server: McpServer, ctx: ToolContext) {
  server.registerTool(
    "promote_release",
    {
      title: "Promote a release to the next channel",
      description: `Points the next channel (dev to staging to prod, skipping what the app does not have) at what a channel serves now: its web bundle, its native build, or whichever of the two differs. Nothing is rebuilt. Works for an app that builds once for every channel; one that builds per channel is refused with \`flavour-mismatch\`, and its admin turns the setting on in the dashboard. ${CONFIRM_HOW}`,
      inputSchema: {
        app: optionalApp,
        from: z
          .string()
          .min(1)
          .max(100)
          .describe(
            "The channel whose release to promote, by id or name (then `app` is required).",
          ),
        to: z
          .string()
          .min(1)
          .max(100)
          .optional()
          .describe("The channel to promote to; by default the next environment's only one."),
        only: z.enum(["ota", "native"]).optional().describe("Move only one of the two."),
        reason: reasonArg,
        confirmation: confirmationArg,
        confirm_channel_name: channelNameArg,
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    guarded(ctx, "promote_release", (args: PromoteArgs) => promote(ctx, args)),
  );
}
