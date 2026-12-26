import { conflict, forbidden } from "../lib/errors";
import { checkConfirmation, issueConfirmation } from "./confirmation";
import type { ToolContext } from "./context";

export const CONFIRM_HOW =
  "Call it once without `confirmation` to get a preview of what changes and a confirmation token; show the preview to the user, then call again with the same arguments and the token (and, for a production channel, `confirm_channel_name`). The token is valid for 5 minutes and only for these exact arguments.";

export const CONFIRM_NEXT =
  "Show this to the user. If they agree, call again with the same arguments plus `confirmation`.";

export interface Confirmable {
  confirmation?: string;
  confirm_channel_name?: string;
  confirm_version?: string;
}

/** Which argument the words a person types out come back in. */
export type TypedArgument = "confirm_channel_name" | "confirm_version";

export type GateStep =
  | { proceed: true }
  | { proceed: false; confirmation: { token: string; expires_at: string } };

/**
 * The confirmation gate every device-facing change passes: without a token it answers with a new
 * one, to go with the preview; with one, it checks the token against this caller and these
 * arguments, and `typed`, such as the production channel's name, against what was typed out.
 */
export function confirmationGate(
  ctx: ToolContext,
  action: string,
  subject: Record<string, unknown>,
  typed: string | null,
  args: Confirmable,
  typedArgument: TypedArgument = "confirm_channel_name",
): GateStep {
  const who = {
    userId: ctx.principal.userId,
    keyId: ctx.principal.credential.type === "api_key" ? ctx.principal.credential.keyId : null,
    action,
    args: subject,
  };
  const now = ctx.deps.now();
  if (!args.confirmation) {
    return {
      proceed: false,
      confirmation: issueConfirmation(ctx.deps.config.SECRET_KEY, who, now),
    };
  }
  const check = checkConfirmation(ctx.deps.config.SECRET_KEY, args.confirmation, who, now);
  if (check === "expired")
    throw conflict("The confirmation expired; ask for a new preview.", "confirmation_expired");
  if (check !== "valid") {
    throw forbidden(
      "That confirmation is for another change or another caller; ask for a new preview.",
      "confirmation_mismatch",
    );
  }
  if (typed !== null && args[typedArgument] !== typed) {
    throw forbidden(
      `This has to be typed out: ${typedArgument} must be exactly "${typed}".`,
      typedArgument,
    );
  }
  return { proceed: true };
}

export interface ConfirmedChange<T> {
  /** The tool's name: a confirmation given to one tool is worth nothing to another. */
  action: string;
  /** What decides the change, with whatever state would make an old preview wrong. */
  subject: Record<string, unknown>;
  /** What a person types out first, or null when agreeing is enough. */
  typed: string | null;
  typedArgument?: TypedArgument;
  args: Confirmable;
  preview: () => Promise<Record<string, unknown>> | Record<string, unknown>;
  apply: () => Promise<T>;
}

/** Shows a change, then makes it once it comes back confirmed. */
export async function confirmChange<T>(ctx: ToolContext, change: ConfirmedChange<T>) {
  const { action, subject, typed, typedArgument = "confirm_channel_name" } = change;
  const step = confirmationGate(ctx, action, subject, typed, change.args, typedArgument);
  if (step.proceed) return change.apply();
  const needs = typedArgument === "confirm_version" ? "needs_version" : "needs_channel_name";
  return {
    preview: { ...(await change.preview()), [needs]: typed },
    confirmation: step.confirmation.token,
    expires_at: step.confirmation.expires_at,
    next: CONFIRM_NEXT,
  };
}
