import type { AssistEndReason } from "@capuchoo/core";
import type { AssistNotice, AssistOutcome } from "@capuchoo/replay";

const END_MESSAGES: Record<AssistEndReason | "failed", string> = {
  agent: "You ended the session.",
  user: "The user stopped the session.",
  background: "The user left the app, which ends the session.",
  expired: "The user did not answer in time.",
  timeout: "The session reached its hour.",
  replaced: "Another assist session for this device replaced this one.",
  denied: "The user declined.",
  error: "The connection to the device was lost.",
  failed: "The session could not start.",
};

/** What the agent reads about how a session ended. */
export function outcomeText(outcome: AssistOutcome): string {
  if (outcome.reason !== "failed") return END_MESSAGES[outcome.reason];
  if (outcome.cause === "refused") return "The server refused this session; ask again.";
  return outcome.error ?? END_MESSAGES.failed;
}

/** One line of the session's log, in the agent's words. */
export function noticeText(notice: AssistNotice): string {
  switch (notice.kind) {
    case "accepted":
      return "The user accepted. You see their screen.";
    case "control-granted":
      return "The user gave you control.";
    case "control-denied":
      return "The user kept control.";
    case "control-returned":
      return "Control is back with the user.";
    case "refused":
      return `${notice.action} refused: ${notice.reason}`;
    case "touch-blocked":
      return "The user tried to touch the screen; it stays yours until you give it back.";
    case "no-control":
      return "The user has not given control.";
    case "rate-limited":
      return "Slow down: too many commands.";
  }
}
