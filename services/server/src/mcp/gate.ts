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
}

export type GateStep =
  | { proceed: true }
  | { proceed: false; confirmation: { token: string; expires_at: string } };

/**
 * The confirmation gate every device-facing change passes: without a token it answers with a new
 * one, to go with the preview; with one, it checks the token against this caller and these
 * arguments, and `typed` - the production channel's name - against what was typed out.
 */
export function confirmationGate(
  ctx: ToolContext,
  action: string,
  subject: Record<string, unknown>,
  typed: string | null,
  args: Confirmable,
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
  if (typed !== null && args.confirm_channel_name !== typed) {
    throw forbidden(
      `This changes production: confirm_channel_name must be exactly "${typed}".`,
      "confirm_channel_name",
    );
  }
  return { proceed: true };
}
