import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { AppRole } from "@capuchoo/core";
import { notFound } from "../../lib/errors";
import { channelsServing } from "../../repositories/channels";
import { editRelease, type ReleaseEdit } from "../../services/releases/edit-release";
import { removeRelease, requireUnservedRelease } from "../../services/releases/remove-release";
import {
  findRelease,
  requireReleaseRole,
  type StoredRelease,
} from "../../services/releases/stored-release";
import { CHANGE } from "../annotations";
import { confirmationArg, reasonArg, uuidArg } from "../args";
import { actorOf, appAccess, guarded, type ToolContext } from "../context";
import { CONFIRM_HOW, confirmChange, type Confirmable } from "../gate";

async function ownRelease(ctx: ToolContext, id: string, minimum: AppRole, action: string) {
  const { db } = ctx.deps;
  const release = (await findRelease(db, "bundles", id)) ?? (await findRelease(db, "natives", id));
  if (!release) throw notFound("Release");
  return { release, access: await appAccess(ctx, release.row.app_id, minimum, action) };
}

const describeRelease = (release: StoredRelease) => ({
  id: release.row.id,
  kind: release.kind === "bundles" ? "ota" : "native",
  version: release.row.version_name,
  ...(release.kind === "natives" ? { version_code: release.row.version_code } : {}),
  flavour: release.row.flavour,
  required: release.row.required,
  notes: release.row.release_notes,
});

interface EditArgs extends Confirmable {
  release: string;
  notes?: string | null;
  required?: boolean;
  reason: string;
}

async function edit(ctx: ToolContext, args: EditArgs) {
  const { release, access } = await ownRelease(ctx, args.release, "developer", "Editing a release");
  await requireReleaseRole(ctx.deps.db, access, release, "Editing a release");
  const patch: ReleaseEdit = {};
  if (args.notes !== undefined && args.notes !== release.row.release_notes)
    patch.release_notes = args.notes;
  if (args.required !== undefined && args.required !== release.row.required)
    patch.required = args.required;
  if (Object.keys(patch).length === 0)
    return { done: true, changed: false, release: describeRelease(release) };

  const apply = async () => ({
    done: true,
    changed: true,
    release: describeRelease(
      await editRelease(ctx.deps, actorOf(ctx, access, args.reason), release, patch),
    ),
  });
  if (patch.required === undefined) return apply();

  const serving = await channelsServing(ctx.deps.db, release.row.id);
  const production = serving.find((channel) => channel.environment === "prod");
  return confirmChange(ctx, {
    action: "edit_release",
    subject: { release: release.row.id, patch, reason: args.reason },
    typed: production?.name ?? null,
    args,
    preview: () => ({
      action: patch.required ? "make a release required" : "make a release optional",
      release: describeRelease(release),
      served_by: serving.map((channel) => channel.name),
      effect: patch.required
        ? "Phones that are offered it must install it before going on."
        : "Phones that are offered it may put it off.",
      ...(patch.release_notes === undefined ? {} : { new_notes: patch.release_notes }),
      reason: args.reason,
    }),
    apply,
  });
}

async function remove(ctx: ToolContext, args: Confirmable & { release: string; reason: string }) {
  const { release, access } = await ownRelease(ctx, args.release, "admin", "Deleting a release");
  await requireUnservedRelease(ctx.deps.db, release.row.id);
  return confirmChange(ctx, {
    action: "delete_release",
    subject: { release: release.row.id, reason: args.reason },
    typed: release.row.version_name,
    typedArgument: "confirm_version",
    args,
    preview: () => ({
      action: "delete",
      release: describeRelease(release),
      effect:
        "The file is deleted for good, so no channel can go back to it. Phones that installed it keep running it.",
      reason: args.reason,
    }),
    apply: async () => {
      await removeRelease(ctx.deps, actorOf(ctx, access, args.reason), release);
      return { done: true, deleted: release.row.version_name };
    },
  });
}

const releaseArg = uuidArg("release").describe("The release's id, from list_releases.");

export function registerReleaseAdminTools(server: McpServer, ctx: ToolContext) {
  server.registerTool(
    "edit_release",
    {
      title: "Edit a release",
      description: `Changes a web bundle's or a native build's notes, or whether phones must install it. New notes are saved at once; for \`required\`: ${CONFIRM_HOW}`,
      inputSchema: {
        release: releaseArg,
        notes: z.string().max(10_000).nullable().optional().describe("Null takes them away."),
        required: z.boolean().optional().describe("Whether phones must install it."),
        reason: reasonArg,
        confirmation: confirmationArg,
        confirm_channel_name: z
          .string()
          .max(100)
          .optional()
          .describe("The production channel that serves it, typed out."),
      },
      annotations: CHANGE,
    },
    guarded(ctx, "edit_release", (args: EditArgs) => edit(ctx, args)),
  );

  server.registerTool(
    "delete_release",
    {
      title: "Delete a release",
      description: `Deletes a web bundle or a native build and its file, for good. Refused while a channel serves it. Needs the admin role, and \`confirm_version\`. ${CONFIRM_HOW}`,
      inputSchema: {
        release: releaseArg,
        reason: reasonArg,
        confirmation: confirmationArg,
        confirm_version: z.string().max(100).optional().describe("Its version, typed out."),
      },
      annotations: CHANGE,
    },
    guarded(ctx, "delete_release", (args: Confirmable & { release: string; reason: string }) =>
      remove(ctx, args),
    ),
  );
}
