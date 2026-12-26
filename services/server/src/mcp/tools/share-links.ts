import { SHARE_LINK_LIMITS } from "@capuchoo/core";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { AppAccess } from "../../access/app-access";
import { badRequest } from "../../lib/errors";
import { listActiveShareLinks, type ActiveShareLink } from "../../repositories/share-links";
import { createShareLink, planShareLink } from "../../services/share-links/create-link";
import { presentShareLink } from "../../services/share-links/present-link";
import { turnOffShareLink } from "../../services/share-links/turn-off-link";
import { CHANGE, READ } from "../annotations";
import { appArg, confirmationArg, reasonArg, uuidArg } from "../args";
import { actorOf, appAccess, guarded, resolveChannel, type ToolContext } from "../context";
import { CONFIRM_HOW, confirmChange, type Confirmable } from "../gate";

const present = (ctx: ToolContext, access: AppAccess, link: ActiveShareLink) =>
  presentShareLink(ctx.deps.config.SECRET_KEY, ctx.origin, access, link);

const openLinks = (ctx: ToolContext, access: AppAccess, id?: string) =>
  listActiveShareLinks(ctx.deps.db, access.app.id, ctx.deps.now(), id);

interface CreateArgs extends Confirmable {
  app: string;
  channel?: string;
  build?: string;
  days: number;
  reason: string;
}

async function create(ctx: ToolContext, args: CreateArgs) {
  if ((args.channel === undefined) === (args.build === undefined))
    throw badRequest("Name either the `channel` or the `build` to share.");
  const access = await appAccess(ctx, args.app, "developer", "Sharing a build");
  const actor = actorOf(ctx, access, args.reason);
  const id =
    args.build ??
    (
      await resolveChannel(
        ctx,
        { app: access.app.id, channel: args.channel ?? "" },
        "developer",
        "Sharing a build",
      )
    ).channel.id;
  const request = { target: args.build ? ("build" as const) : ("channel" as const), id };
  const plan = await planShareLink(ctx.deps, actor, { ...request, days: args.days });
  const open = await openLinks(ctx, access);
  return confirmChange(ctx, {
    action: "create_share_link",
    subject: {
      app: access.app.id,
      ...request,
      days: args.days,
      reason: args.reason,
      open: open.map((link) => link.id),
    },
    typed: null,
    args,
    preview: () => ({
      action: "make a public download link",
      ...plan.details,
      environment: plan.environment,
      days: args.days,
      effect:
        "Anyone who has the link can download the app, without an account, until it ends or is turned off.",
      links_open_now: open.length,
      reason: args.reason,
    }),
    apply: async () => {
      const [link] = await openLinks(
        ctx,
        access,
        await createShareLink(ctx.deps, actor, { ...request, days: args.days }),
      );
      return { done: true, link: link ? present(ctx, access, link) : null };
    },
  });
}

export function registerShareLinkTools(server: McpServer, ctx: ToolContext) {
  server.registerTool(
    "list_share_links",
    {
      title: "List download links",
      description:
        "The public download links of an app that still open: what each one gives, until when, how often it was used, and its address for whoever may share it. Needs the developer role.",
      inputSchema: { app: appArg },
      annotations: READ,
    },
    guarded(ctx, "list_share_links", async (args: { app: string }) => {
      const access = await appAccess(ctx, args.app, "developer", "Seeing share links");
      const links = await openLinks(ctx, access);
      return { links: links.map((link) => present(ctx, access, link)) };
    }),
  );

  server.registerTool(
    "create_share_link",
    {
      title: "Make a download link",
      description: `Makes a link anyone can download the Android app from, without an account: of a channel, always giving what it serves, or of one native build. Needs the role that delivers there. ${CONFIRM_HOW}`,
      inputSchema: {
        app: appArg,
        channel: z.string().min(1).max(100).optional().describe("A channel's id or name."),
        build: uuidArg("native build").optional(),
        days: z
          .number()
          .int()
          .min(SHARE_LINK_LIMITS.minDays)
          .max(SHARE_LINK_LIMITS.maxDays)
          .default(SHARE_LINK_LIMITS.defaultDays)
          .describe("How long it opens."),
        reason: reasonArg,
        confirmation: confirmationArg,
      },
      annotations: { ...CHANGE, idempotentHint: false },
    },
    guarded(ctx, "create_share_link", (args: CreateArgs) => create(ctx, args)),
  );

  server.registerTool(
    "turn_off_share_link",
    {
      title: "Turn a download link off",
      description:
        "Ends a public download link now, for good; a new one can be made. Only do it when the user asked for it. Needs the developer role.",
      inputSchema: { app: appArg, link: uuidArg("link"), reason: reasonArg },
      annotations: CHANGE,
    },
    guarded(
      ctx,
      "turn_off_share_link",
      async (args: { app: string; link: string; reason: string }) => {
        const access = await appAccess(ctx, args.app, "developer", "Turning off a share link");
        await turnOffShareLink(ctx.deps, actorOf(ctx, access, args.reason), args.link);
        return { done: true, turned_off: args.link };
      },
    ),
  );
}
