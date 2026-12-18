import type { AssistControl, AssistEndReason } from "@capuchoo/core";
import type { RecordingAsset } from "./types";

export interface AssistSessionInfo {
  id: string;
  app_id: string;
  device_uuid: string;
  status: "waiting" | "active" | "ended";
  control: AssistControl;
  agent: string;
  device_connected: boolean;
  created_at: string;
  invite_expires_at: string;
  ends_at: string;
}

export interface AssistStart {
  session: AssistSessionInfo;
  ticket: string;
  socket_url: string;
  assets: RecordingAsset[];
}

/** The server calls an assist session needs; each app passes its own HTTP client's. */
export interface AssistApi {
  /** Opens an assist session for a device. */
  start: (deviceUuid: string) => Promise<AssistStart>;
  /** Ends it on the server; a failure is ignored. */
  end: (sessionId: string) => Promise<unknown>;
}

/** A ticket to watch a live device over a socket. */
export interface WatchTicket {
  room: string;
  ticket: string;
  socket_url: string;
}

/** Asks the server for a watch ticket; rejects when the device is not live. */
export type StartWatch = (deviceUuid: string) => Promise<WatchTicket>;

/**
 * Where the agent's side of a session stands: asking the server, waiting for the user to accept,
 * watching (with or without control), or over.
 */
export type AssistPhase = "starting" | "waiting" | "live" | "ended";

export type AssistNoticeTone = "info" | "warning" | "danger";

/** What happened during a session, as a code; each app words it for its own users. */
export type AssistNoticeCode =
  | { kind: "accepted" }
  | { kind: "control-granted" }
  | { kind: "control-denied" }
  | { kind: "control-returned" }
  | { kind: "refused"; action: string; reason: string }
  | { kind: "touch-blocked" }
  | { kind: "no-control" }
  | { kind: "rate-limited" };

export type AssistNotice = AssistNoticeCode & {
  id: number;
  at: number;
  tone: AssistNoticeTone;
};

/**
 * How a session ended. `failed` is a session that never ran: the server refused it, or starting it
 * threw, with the error's message when it had one.
 */
export type AssistOutcome =
  | { reason: AssistEndReason }
  | { reason: "failed"; cause: "refused" }
  | { reason: "failed"; cause: "start"; error: string | null };
