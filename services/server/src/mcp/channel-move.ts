import type { AppAccess } from "../access/app-access";
import type { Channel } from "../db/schema";
import { channelHealth } from "../repositories/device-events";
import { currentOf, evaluatePointer, pointChannel, type Artefact } from "../services/delivery";
import type { ToolContext } from "./context";
import { CONFIRM_NEXT, confirmationGate, type Confirmable } from "./gate";

export const describeArtefact = (artefact: Artefact | undefined) =>
  artefact
    ? artefact.kind === "ota"
      ? {
          kind: "ota",
          id: artefact.row.id,
          version: artefact.row.version_name,
          flavour: artefact.row.flavour,
        }
      : {
          kind: "native",
          id: artefact.row.id,
          version: artefact.row.version_name,
          version_code: artefact.row.version_code,
          flavour: artefact.row.flavour,
        }
    : null;

export async function devicesOn(ctx: ToolContext, access: AppAccess, channel: Channel) {
  const health = await channelHealth(ctx.deps.db, access.app.id, ctx.deps.now());
  const row = health.find((entry) => entry.channel_id === channel.id);
  return { devices: row?.devices ?? 0, active_24h: row?.active_24h ?? 0 };
}

export const productionName = (channel: Channel) =>
  channel.environment === "prod" ? channel.name : null;

export interface ChannelMove {
  /** The tool's name: a confirmation given to one tool is worth nothing to another. */
  action: string;
  access: AppAccess;
  channel: Channel;
  artefacts: Artefact[];
  rollback: boolean;
  /** The channel whose release this is, when it is promoted rather than named. */
  from?: Channel;
  args: Confirmable & { reason: string };
}

/**
 * Every tool that moves a channel's pointers ends here: nothing to do, refused, a preview with a
 * confirmation token, or, with the token and production's name, the move itself.
 */
export async function moveChannel(ctx: ToolContext, input: ChannelMove) {
  const { action, access, channel, artefacts, rollback } = input;
  const state = await currentOf(ctx.deps, channel);
  const native = artefacts.find((artefact) => artefact.kind === "native");
  const ota = artefacts.find((artefact) => artefact.kind === "ota");
  const verdicts = await Promise.all(
    artefacts.map((artefact) =>
      evaluatePointer(
        ctx.deps,
        channel,
        artefact.kind === "ota" && native?.kind === "native"
          ? { ...state, native: native.row }
          : state,
        artefact,
        rollback,
      ),
    ),
  );
  const serving = artefacts.every((artefact) =>
    artefact.kind === "ota"
      ? channel.current_bundle_id === artefact.row.id
      : channel.current_native_id === artefact.row.id,
  );
  if (serving) {
    return {
      done: true,
      changed: false,
      channel: channel.name,
      note: "The channel already serves this; nothing to do.",
    };
  }
  const refused = verdicts.find((verdict) => !verdict.ok);
  const subject = {
    channel: channel.id,
    ota: ota?.row.id ?? null,
    native: native?.row.id ?? null,
    rollback,
    reason: input.args.reason,
    ...(input.from ? { from: input.from.id } : {}),
  };
  const step = refused
    ? null
    : confirmationGate(ctx, action, subject, productionName(channel), input.args);
  if (refused && !refused.ok) {
    return { refused: true, reason: refused.reason, message: refused.message };
  }
  if (step && !step.proceed) {
    return {
      preview: {
        action: input.from ? "promote" : rollback ? "roll back" : "deliver",
        ...(input.from ? { from_channel: input.from.name } : {}),
        channel: channel.name,
        environment: channel.environment,
        from: {
          ota: state.bundle?.version_name ?? null,
          native: state.native
            ? `${state.native.version_name} (${state.native.version_code})`
            : null,
        },
        to: { ota: describeArtefact(ota), native: describeArtefact(native) },
        reach: await devicesOn(ctx, access, channel),
        reason: input.args.reason,
        needs_channel_name: channel.environment === "prod",
      },
      confirmation: step.confirmation.token,
      expires_at: step.confirmation.expires_at,
      next: CONFIRM_NEXT,
    };
  }
  const updated = await pointChannel(ctx.deps, {
    access,
    principal: ctx.principal,
    channel,
    artefacts,
    rollback,
    reason: input.args.reason,
    ip: ctx.ip,
  });
  return {
    done: true,
    channel: updated.name,
    now_serving: {
      ota: describeArtefact(ota)?.version ?? state.bundle?.version_name ?? null,
      native: describeArtefact(native),
    },
  };
}
