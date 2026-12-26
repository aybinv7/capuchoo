import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { serializeRecordingRule } from "../../http/recording-serializers";
import { notFound } from "../../lib/errors";
import { findRuleById, listRules } from "../../repositories/recording-rules";
import { findSession } from "../../repositories/recording-sessions";
import { removeRecording, removeRecordingRule } from "../../services/recording-removal";
import { CHANGE, READ, WRITE } from "../annotations";
import { appArg, confirmationArg, reasonArg, uuidArg, whyArg } from "../args";
import { actorOf, appAccess, guarded, iso, type ToolContext } from "../context";
import { CONFIRM_HOW, confirmChange, type Confirmable } from "../gate";

async function removeSession(
  ctx: ToolContext,
  args: Confirmable & { session: string; reason: string },
) {
  const session = await findSession(ctx.deps.db, args.session);
  if (!session) throw notFound("Session");
  const access = await appAccess(ctx, session.app_id, "developer", "Deleting a recording");
  return confirmChange(ctx, {
    action: "delete_session",
    subject: { session: session.id, reason: args.reason },
    typed: null,
    args,
    preview: () => ({
      action: "delete a recorded session",
      session: {
        id: session.id,
        device: session.device_id,
        version: session.version_name,
        started_at: iso(session.started_at),
        errors: session.error_count,
      },
      effect: "The recording is deleted for good. The errors found in it stay listed.",
      reason: args.reason,
    }),
    apply: async () => {
      await removeRecording(ctx.deps, actorOf(ctx, access, args.reason), session.id);
      return { done: true, deleted: session.id };
    },
  });
}

export function registerRecordingAdminTools(server: McpServer, ctx: ToolContext) {
  server.registerTool(
    "list_recording_rules",
    {
      title: "List recording rules",
      description:
        "What an app's devices record: the rule of the app, of each channel and of each device that has one. A narrower rule is laid over a wider one.",
      inputSchema: { app: appArg },
      annotations: READ,
    },
    guarded(ctx, "list_recording_rules", async (args: { app: string }) => {
      const { app } = await appAccess(ctx, args.app, "viewer", "Reading recording rules");
      return { rules: (await listRules(ctx.deps.db, app.id)).map(serializeRecordingRule) };
    }),
  );

  server.registerTool(
    "delete_recording_rule",
    {
      title: "Delete a recording rule",
      description:
        "Takes a recording rule away, so its devices follow the wider rule again or the defaults. set_recording_rule puts one back. Needs the developer role.",
      inputSchema: { rule: uuidArg("rule"), reason: whyArg },
      annotations: WRITE,
    },
    guarded(ctx, "delete_recording_rule", async (args: { rule: string; reason?: string }) => {
      const rule = await findRuleById(ctx.deps.db, args.rule);
      if (!rule) throw notFound("Recording rule");
      const access = await appAccess(ctx, rule.app_id, "developer", "Changing what devices record");
      await removeRecordingRule(ctx.deps, actorOf(ctx, access, args.reason), rule);
      return { done: true, deleted: rule.id, scope: rule.scope };
    }),
  );

  server.registerTool(
    "delete_session",
    {
      title: "Delete a recorded session",
      description: `Deletes one recording and its files, for good. Needs the developer role. ${CONFIRM_HOW}`,
      inputSchema: {
        session: uuidArg("session"),
        reason: reasonArg,
        confirmation: confirmationArg,
      },
      annotations: CHANGE,
    },
    guarded(ctx, "delete_session", (args: Confirmable & { session: string; reason: string }) =>
      removeSession(ctx, args),
    ),
  );
}
