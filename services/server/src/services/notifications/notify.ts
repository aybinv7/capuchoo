import type { Deps } from "../../http/context";
import {
  appRecipients,
  deleteTokens,
  insertNotifications,
  pushEnabled,
  pushTokensFor,
} from "../../repositories/notifications";
import {
  describeNotification,
  NOTIFICATION_KINDS,
  type NotificationData,
  type NotificationKind,
} from "./kinds";

export interface NotifyInput {
  appId: string;
  kind: NotificationKind;
  data: NotificationData;
  /** Who caused it: they already know, so they are not told. */
  actorUserId: string | null;
  /** Repeats with the same tag replace each other on the phone. */
  tag: string;
}

/**
 * Tells the people on an app what just happened: an inbox row each, then a push to every phone of
 * those who want it. Runs after the response as a background task - a notification must never
 * slow, or fail, the delivery it reports.
 */
export function notify(deps: Deps, input: NotifyInput): void {
  deps.tasks.run(`notify ${input.kind}`, () => deliver(deps, input));
}

export async function deliver(deps: Deps, input: NotifyInput): Promise<void> {
  const rule = NOTIFICATION_KINDS[input.kind];
  const recipients = (await appRecipients(deps.db, input.appId, rule.minRole)).filter(
    (id) => id !== input.actorUserId,
  );
  if (recipients.length === 0) return;

  const text = describeNotification(input.kind, input.data);
  const inserted = await insertNotifications(
    deps.db,
    recipients.map((userId) => ({
      user_id: userId,
      app_id: input.appId,
      kind: input.kind,
      title: text.title,
      body: text.body,
      data: input.data,
    })),
  );
  deps.hub.publish({ type: "notification", appId: input.appId, data: { kind: input.kind } });

  if (!deps.push.enabled) return;
  const wanting = await pushEnabled(deps.db, recipients, input.kind, rule.push);
  const tokens = await pushTokensFor(deps.db, wanting);
  const idFor = new Map(inserted.map((row) => [row.user_id, String(row.id)]));
  const payload = Object.fromEntries(
    Object.entries({ kind: input.kind, ...input.data }).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );

  const dead: string[] = [];
  await Promise.all(
    tokens.map(async ({ token, user_id }) => {
      const outcome = await deps.push.send({
        token,
        text,
        tag: input.tag,
        data: { ...payload, notification_id: idFor.get(user_id) ?? "" },
      });
      if (outcome === "unregistered") dead.push(token);
    }),
  );
  await deleteTokens(deps.db, dead);
}
