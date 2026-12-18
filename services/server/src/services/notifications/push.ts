import type { NotificationText } from "./kinds";

export interface PushMessage {
  token: string;
  text: NotificationText;
  /** Delivered to the app as-is; FCM requires every value to be a string. */
  data: Record<string, string>;
  /** Collapses repeats on the phone: a second delivery to one channel replaces the first. */
  tag: string;
}

export type PushOutcome = "sent" | "unregistered" | "failed";

/** Where pushes go. The disabled sender keeps the inbox working on a server without Firebase. */
export interface PushSender {
  readonly enabled: boolean;
  send(message: PushMessage): Promise<PushOutcome>;
}

export const disabledPush: PushSender = {
  enabled: false,
  send: () => Promise.resolve("failed"),
};
