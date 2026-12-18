import type { AppRole } from "@capuchoo/core";

/**
 * What a person can be told about. Each kind names the weakest role it reaches: a tester hears
 * that a build is waiting, a developer also hears that a channel was paused.
 */
export const NOTIFICATION_KINDS = {
  build: { minRole: "tester", push: true },
  delivery: { minRole: "tester", push: true },
  rollback: { minRole: "tester", push: true },
  paused: { minRole: "developer", push: true },
  resumed: { minRole: "developer", push: false },
} as const satisfies Record<string, { minRole: AppRole; push: boolean }>;

export type NotificationKind = keyof typeof NOTIFICATION_KINDS;

export function isNotificationKind(value: unknown): value is NotificationKind {
  return typeof value === "string" && Object.hasOwn(NOTIFICATION_KINDS, value);
}

/**
 * Everything a client needs to render a notification in its own language and to open the right
 * screen. Strings only, because FCM data payloads are string maps.
 */
export interface NotificationData {
  app_id: string;
  app_name: string;
  version?: string;
  channel?: string;
  channel_id?: string;
  flavour?: string;
  artefact_kind?: "native" | "ota";
  artefact_id?: string;
  actor?: string;
}

export interface NotificationText {
  title: string;
  body: string;
  /** Android string resources the app ships in every language, with their arguments. */
  titleKey: string;
  titleArgs: string[];
  bodyKey: string;
  bodyArgs: string[];
}

/** The English fallback and the localisable keys, from the structured data alone. */
export function describeNotification(
  kind: NotificationKind,
  data: NotificationData,
): NotificationText {
  const app = data.app_name;
  const version = data.version ?? "";
  const channel = data.channel ?? "";
  const actor = data.actor ?? "";
  switch (kind) {
    case "build":
      return {
        title: `${app} ${version} is ready`,
        body: channel ? `New build on ${channel}` : "A new build was uploaded",
        titleKey: "notif_build_title",
        titleArgs: [app, version],
        bodyKey: channel ? "notif_build_body_channel" : "notif_build_body",
        bodyArgs: channel ? [channel] : [],
      };
    case "delivery":
      return {
        title: `${app} ${version} on ${channel}`,
        body: actor ? `Delivered by ${actor}` : "Delivered",
        titleKey: "notif_delivery_title",
        titleArgs: [app, version, channel],
        bodyKey: actor ? "notif_by" : "notif_delivered",
        bodyArgs: actor ? [actor] : [],
      };
    case "rollback":
      return {
        title: `${channel} rolled back to ${version}`,
        body: app,
        titleKey: "notif_rollback_title",
        titleArgs: [channel, version],
        bodyKey: "notif_app",
        bodyArgs: [app],
      };
    case "paused":
      return {
        title: `${channel} is paused`,
        body: actor ? `${app} · paused by ${actor}` : app,
        titleKey: "notif_paused_title",
        titleArgs: [channel],
        bodyKey: "notif_app",
        bodyArgs: [app],
      };
    case "resumed":
      return {
        title: `${channel} delivers again`,
        body: app,
        titleKey: "notif_resumed_title",
        titleArgs: [channel],
        bodyKey: "notif_app",
        bodyArgs: [app],
      };
  }
}
