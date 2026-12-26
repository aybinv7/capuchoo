import { CI_BUILD_TYPES, CI_RUN_ACTIONS, describeCiRun } from "@capuchoo/core";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Build } from "../../db/schema";
import { badRequest } from "../../lib/errors";
import { listBuilds } from "../../repositories/builds";
import { findChannelByName } from "../../repositories/channels";
import { cancelRun, ownRun, planRun, rerunRun, runRefs, startRun } from "../../services/ci";
import { READ_CI, RUN } from "../annotations";
import { appArg, channelNameArg, confirmationArg, reasonArg, uuidArg } from "../args";
import { devicesOn, productionName } from "../channel-move";
import { audit, guarded, type ToolContext } from "../context";
import { CONFIRM_HOW, confirmChange, type Confirmable } from "../gate";

/** What is typed when the channel a run publishes to was never recorded: it may be production. */
const UNKNOWN_TARGET = "production";

const describeRun = (build: Build) => ({
  id: build.id,
  title: build.title,
  status: build.status,
  ref: build.ref,
  channel: build.channel_name,
  url: build.pipeline_url,
});

interface StartArgs extends Confirmable {
  app: string;
  action: (typeof CI_RUN_ACTIONS)[number];
  ref: string;
  channel?: string;
  version?: string;
  client?: string;
  notes?: string;
  build_type: (typeof CI_BUILD_TYPES)[number];
  reason: string;
}

async function start(ctx: ToolContext, args: StartArgs) {
  const { action, ref, channel, version, client, notes, build_type } = args;
  if ((action === "ota" || action === "native") && !channel)
    throw badRequest("Name the `channel` to publish to.");
  const body = { action, ref, channel, version, client, notes, build_type };
  const { access, request, environment, provider } = await planRun(
    ctx.deps,
    ctx.principal,
    args.app,
    body,
  );
  const appId = access.app.id;
  const apply = async () => {
    const { build, html_url } = await startRun(ctx.deps, ctx.principal, appId, body);
    await audit(ctx, access, {
      action: "ci.run.start",
      targetType: "ci",
      details: {
        action,
        ref,
        channel: request.channel,
        client: request.client,
        build_id: build?.id ?? null,
        reason: args.reason,
      },
    });
    return { done: true, run: build ? describeRun(build) : null, url: html_url };
  };
  if (environment === null) return apply();

  const name = request.client ? `prod-${request.client}` : (request.channel ?? "");
  const [target, latest] = await Promise.all([
    findChannelByName(ctx.deps.db, appId, name),
    listBuilds(ctx.deps.db, appId, 1, { topLevel: true }),
  ]);
  return confirmChange(ctx, {
    action: "start_pipeline",
    subject: { app: appId, request, reason: args.reason, after: latest[0]?.id ?? null },
    typed: environment === "prod" ? (target ? productionName(target) : name) : null,
    args,
    preview: async () => ({
      action: describeCiRun(request),
      runs_on: provider,
      ref,
      channel: name,
      environment,
      version: request.version ?? "the ref's own",
      ...(action === "native" ? { build_type: request.buildType } : {}),
      notes: request.notes,
      reach: target ? await devicesOn(ctx, access, target) : null,
      ...(target?.paused
        ? { warning: `${name} is paused: phones get this only once it is resumed.` }
        : {}),
      reason: args.reason,
    }),
    apply,
  });
}

/** Where a run publishes, for one that is about to run again. */
async function targetOf(ctx: ToolContext, build: Build) {
  if (!build.channel_name) return { channel: null, typed: UNKNOWN_TARGET };
  const channel = await findChannelByName(ctx.deps.db, build.app_id, build.channel_name);
  return { channel: build.channel_name, typed: channel ? productionName(channel) : UNKNOWN_TARGET };
}

async function rerun(
  ctx: ToolContext,
  args: Confirmable & { build: string; failed_only: boolean; reason: string },
) {
  const { build, access } = await ownRun(
    ctx.deps,
    ctx.principal,
    args.build,
    "developer",
    "Re-running a pipeline",
  );
  const { channel, typed } = await targetOf(ctx, build);
  return confirmChange(ctx, {
    action: "rerun_pipeline",
    subject: {
      build: build.id,
      failed_only: args.failed_only,
      reason: args.reason,
      attempt: build.run_attempt,
      finished_at: build.finished_at,
    },
    typed,
    args,
    preview: () => ({
      action: args.failed_only ? "run the failed jobs again" : "run every job again",
      run: describeRun(build),
      publishes_to: channel ?? "not recorded, so it is treated as production",
      reason: args.reason,
    }),
    apply: async () => {
      const started = await rerunRun(ctx.deps, ctx.principal, build.id, args.failed_only);
      await audit(ctx, access, {
        action: "ci.run.rerun",
        targetType: "ci",
        details: { build_id: build.id, failed_only: args.failed_only, reason: args.reason },
      });
      return { done: true, run: describeRun(started) };
    },
  });
}

async function cancel(ctx: ToolContext, args: { build: string; reason: string }) {
  const { access } = await ownRun(
    ctx.deps,
    ctx.principal,
    args.build,
    "developer",
    "Cancelling a pipeline",
  );
  const build = await cancelRun(ctx.deps, ctx.principal, args.build);
  await audit(ctx, access, {
    action: "ci.run.cancel",
    targetType: "ci",
    details: { build_id: build.id, reason: args.reason },
  });
  return {
    done: true,
    run: describeRun(build),
    note: "Jobs still running or queued are stopped. An upload already under way may still finish; build_details says how it ended.",
  };
}

export function registerPipelineTools(server: McpServer, ctx: ToolContext) {
  server.registerTool(
    "list_refs",
    {
      title: "List branches and tags",
      description:
        "The branches and tags a pipeline can run on, and the default branch. Needs the developer role.",
      inputSchema: { app: appArg },
      annotations: READ_CI,
    },
    guarded(ctx, "list_refs", (args: { app: string }) =>
      runRefs(ctx.deps, ctx.principal, args.app),
    ),
  );

  server.registerTool(
    "start_pipeline",
    {
      title: "Start a pipeline",
      description: `Starts the app's GitHub or GitLab pipeline: \`ota\` publishes a web bundle, \`native\` builds and publishes the app itself, \`deliver\` points a client's channel at a version prod serves, and \`check\` rehearses without publishing, so it starts at once. For the others: ${CONFIRM_HOW} Follow it with build_details.`,
      inputSchema: {
        app: appArg,
        action: z.enum(CI_RUN_ACTIONS),
        ref: z.string().min(1).max(200).describe("The branch or tag to run on; see list_refs."),
        channel: z
          .string()
          .max(64)
          .optional()
          .describe("For ota and native: the name of the channel to publish to."),
        version: z
          .string()
          .max(64)
          .optional()
          .describe("auto, an exact x.y.z, or nothing for the ref's own; deliver needs it exact."),
        client: z.string().max(64).optional().describe("For deliver: the client's name."),
        notes: z.string().max(500).optional().describe("Release notes."),
        build_type: z
          .enum(CI_BUILD_TYPES)
          .default("release")
          .describe("For native: debug is signed with a test key."),
        reason: reasonArg,
        confirmation: confirmationArg,
        confirm_channel_name: channelNameArg,
      },
      annotations: RUN,
    },
    guarded(ctx, "start_pipeline", (args: StartArgs) => start(ctx, args)),
  );

  server.registerTool(
    "cancel_pipeline",
    {
      title: "Cancel a pipeline",
      description:
        "Stops a pipeline run that is queued or running, at once. Only do it when the user asked for it. Needs the developer role.",
      inputSchema: { build: uuidArg("run"), reason: reasonArg },
      annotations: RUN,
    },
    guarded(ctx, "cancel_pipeline", (args: { build: string; reason: string }) => cancel(ctx, args)),
  );

  server.registerTool(
    "rerun_pipeline",
    {
      title: "Run a pipeline again",
      description: `Runs a finished pipeline again, all of it or only the jobs that failed. It publishes to the same channel; when that was never recorded it is treated as production. ${CONFIRM_HOW}`,
      inputSchema: {
        build: uuidArg("run"),
        failed_only: z.boolean().default(true),
        reason: reasonArg,
        confirmation: confirmationArg,
        confirm_channel_name: z
          .string()
          .max(100)
          .optional()
          .describe("The words the preview asks for, typed out."),
      },
      annotations: RUN,
    },
    guarded(
      ctx,
      "rerun_pipeline",
      (args: Confirmable & { build: string; failed_only: boolean; reason: string }) =>
        rerun(ctx, args),
    ),
  );
}
