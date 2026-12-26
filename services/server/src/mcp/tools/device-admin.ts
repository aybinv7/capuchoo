import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { requireDeliverRole } from "../../access/app-access";
import type { Device } from "../../db/schema";
import { listChannels } from "../../repositories/channels";
import { currentOf } from "../../services/delivery";
import { assignDevice } from "../../services/devices/assign-device";
import { removeDevice } from "../../services/devices/remove-device";
import { CHANGE } from "../annotations";
import { confirmationArg, deviceArg, optionalApp, reasonArg } from "../args";
import { actorOf, guarded, iso, resolveChannel, resolveDevice, type ToolContext } from "../context";
import { CONFIRM_HOW, confirmChange, type Confirmable } from "../gate";

interface DeviceArgs extends Confirmable {
  app?: string;
  device: string;
  reason: string;
}

const describeDevice = (device: Device) => ({
  id: device.id,
  name: device.custom_id ?? device.device_name ?? device.device_id,
  model: device.model,
  version: device.version_name,
  version_code: device.version_code,
  last_seen_at: iso(device.last_seen_at),
});

async function assign(ctx: ToolContext, args: DeviceArgs & { channel?: string }) {
  const { access, device } = await resolveDevice(ctx, args, "developer", "Assigning a device");
  const target =
    args.channel === undefined
      ? null
      : (
          await resolveChannel(
            ctx,
            { app: access.app.id, channel: args.channel },
            "developer",
            "Assigning a device",
          )
        ).channel;
  if (target) requireDeliverRole(access, target.environment, "Assigning a device");
  if (device.assigned_channel_id === (target?.id ?? null))
    return { done: true, changed: false, device: describeDevice(device) };
  return confirmChange(ctx, {
    action: "assign_device",
    subject: {
      device: device.id,
      from: device.assigned_channel_id,
      to: target?.id ?? null,
      reason: args.reason,
    },
    typed: null,
    args,
    preview: async () => {
      const [channels, serving] = await Promise.all([
        listChannels(ctx.deps.db, access.app.id),
        target ? currentOf(ctx.deps, target) : null,
      ]);
      const nameOf = (id: string | null) =>
        channels.find((channel) => channel.id === id)?.name ?? null;
      return {
        action: target ? "put a phone on a channel" : "give a phone back its own channel",
        device: describeDevice(device),
        from: nameOf(device.assigned_channel_id ?? device.channel_id),
        to: target?.name ?? nameOf(device.followed_channel_id) ?? "the channel its app reports",
        ...(serving
          ? {
              it_would_get: {
                ota: serving.bundle?.version_name ?? null,
                native: serving.native
                  ? `${serving.native.version_name} (${serving.native.version_code})`
                  : null,
              },
            }
          : {}),
        note: "The phone moves on its next check, usually when the app opens.",
        reason: args.reason,
      };
    },
    apply: async () => {
      const updated = await assignDevice(
        ctx.deps,
        actorOf(ctx, access, args.reason),
        device,
        target,
      );
      return {
        done: true,
        changed: true,
        device: describeDevice(updated),
        assigned_to: target?.name ?? null,
      };
    },
  });
}

async function remove(ctx: ToolContext, args: DeviceArgs) {
  const { access, device } = await resolveDevice(ctx, args, "admin", "Removing a device");
  return confirmChange(ctx, {
    action: "remove_device",
    subject: { device: device.id, reason: args.reason },
    typed: null,
    args,
    preview: () => ({
      action: "remove a phone from the list",
      device: describeDevice(device),
      effect:
        "Its record, its update history and the channel it was put on are deleted. If the app is still installed it registers again on its next check.",
      reason: args.reason,
    }),
    apply: async () => {
      await removeDevice(ctx.deps, actorOf(ctx, access, args.reason), device);
      return { done: true, removed: device.id };
    },
  });
}

export function registerDeviceAdminTools(server: McpServer, ctx: ToolContext) {
  server.registerTool(
    "assign_device",
    {
      title: "Put a phone on a channel",
      description: `Makes one phone follow a channel, whatever its app was built for; leave \`channel\` out to give it back its own. Needs the role that delivers to that channel. ${CONFIRM_HOW}`,
      inputSchema: {
        app: optionalApp,
        device: deviceArg,
        channel: z
          .string()
          .min(1)
          .max(100)
          .optional()
          .describe("The channel's id or name; without it the phone goes back to its own."),
        reason: reasonArg,
        confirmation: confirmationArg,
      },
      annotations: CHANGE,
    },
    guarded(ctx, "assign_device", (args: DeviceArgs & { channel?: string }) => assign(ctx, args)),
  );

  server.registerTool(
    "remove_device",
    {
      title: "Remove a phone",
      description: `Forgets a phone, for one that is gone or was a test. Needs the admin role. ${CONFIRM_HOW}`,
      inputSchema: {
        app: optionalApp,
        device: deviceArg,
        reason: reasonArg,
        confirmation: confirmationArg,
      },
      annotations: CHANGE,
    },
    guarded(ctx, "remove_device", (args: DeviceArgs) => remove(ctx, args)),
  );
}
