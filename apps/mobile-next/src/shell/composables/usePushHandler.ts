import type { PluginListenerHandle } from "@capacitor/core";
import { Capacitor } from "@capacitor/core";
import { PushNotifications, type PushNotificationSchema } from "@capacitor/push-notifications";
import { findAppAnywhere } from "@/domains/accounts/accounts.repository";
import { meApi } from "@/shared/api/me";
import { getDatabase } from "@/shared/database";
import { useOpenNotification } from "@/shared/inbox/useOpenNotification";
import { CapuchooDevice } from "@/shared/native/device";
import { pushControl } from "@/shared/push/pushControl";
import { pushToken } from "@/shared/push/pushToken";
import { credentialsOf, useSession } from "@/shared/session/useSession";
import { inboxSync } from "@/shared/sync/inboxSync";

const CHANNEL_ID = "capuchoo";

function stringData(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object") return {};
  return Object.fromEntries(
    Object.entries(raw).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
}

/**
 * Firebase push, installed once by the shell. Registration happens only once the person has
 * granted it - from the inbox, not ambushed at launch - and the token is then registered with
 * every signed-in server, including servers signed in to later. A push received in the foreground
 * refreshes the inbox; a tapped one opens what it is about.
 *
 * Without `google-services.json` in the build there is no Firebase to register with, and asking
 * anyway crashes the app natively, so the build is checked first. That is reported as `unconfigured` and
 * the inbox keeps working by syncing, so a build without push is degraded, not broken.
 */
export function usePushHandler(): void {
  if (!Capacitor.isNativePlatform()) {
    pushControl.setPermission("unavailable");
    return;
  }
  const { t } = useI18n();
  const session = useSession();
  const openNotification = useOpenNotification();
  const handles: Promise<PluginListenerHandle>[] = [];
  const registeredWith = new Set<string>();

  async function registerWith(accountIds: readonly string[]): Promise<void> {
    const token = pushToken.current.value;
    if (!token) return;
    await Promise.all(
      accountIds
        .filter((id) => !registeredWith.has(`${id}|${token}`))
        .map(async (id) => {
          const credentials = credentialsOf(id);
          if (!credentials) return;
          try {
            await meApi.registerPush(credentials, token, null);
            registeredWith.add(`${id}|${token}`);
          } catch (error) {
            console.warn("[push] could not register with a server", error);
          }
        }),
    );
  }

  async function placeOf(data: Record<string, string>) {
    if (!data.app_id) return null;
    const [row] = await findAppAnywhere(getDatabase().db, data.app_id, session.accountId.value);
    return row
      ? { accountId: row.account_id, organizationId: row.organization_id, appId: row.id }
      : null;
  }

  async function received(notification: PushNotificationSchema): Promise<void> {
    const place = await placeOf(stringData(notification.data));
    const accountId = place?.accountId ?? session.accountId.value;
    if (accountId) await inboxSync.run(accountId).catch(() => undefined);
  }

  const configured: Promise<boolean> = CapuchooDevice.pushConfigured()
    .then((result) => result.configured)
    .catch(() => false);

  async function start(): Promise<void> {
    await PushNotifications.createChannel({
      id: CHANNEL_ID,
      name: t("push.channel"),
      importance: 4,
      visibility: 1,
    }).catch(() => undefined);
    await PushNotifications.register();
  }

  handles.push(
    PushNotifications.addListener("registration", ({ value }) => {
      pushToken.set(value);
      pushControl.setPermission("granted");
      void registerWith(session.accounts.value.map((account) => account.id));
    }),
    PushNotifications.addListener("registrationError", (error) => {
      console.warn("[push] Firebase could not register", error);
      pushControl.setPermission("failed");
    }),
    PushNotifications.addListener("pushNotificationReceived", (notification) => {
      void received(notification);
    }),
    PushNotifications.addListener("pushNotificationActionPerformed", ({ notification }) => {
      const data = stringData(notification.data);
      void (async () => {
        const place = await placeOf(data);
        if (place) void inboxSync.run(place.accountId).catch(() => undefined);
        await openNotification(place, data.kind ?? "", data);
      })();
    }),
  );

  pushControl.provide(async () => {
    if (!(await configured)) return;
    const current = await PushNotifications.checkPermissions();
    const answer =
      current.receive === "granted" ? current : await PushNotifications.requestPermissions();
    if (answer.receive !== "granted") {
      pushControl.setPermission("denied");
      return;
    }
    await start();
  });

  void configured
    .then(async (ready) => {
      if (!ready) {
        pushControl.setPermission("unconfigured");
        return;
      }
      const { receive } = await PushNotifications.checkPermissions();
      if (receive === "granted") await start();
      else pushControl.setPermission(receive === "denied" ? "denied" : "prompt");
    })
    .catch((error: unknown) => {
      console.warn("[push] unavailable", error);
      pushControl.setPermission("unavailable");
    });

  watch(
    () => session.accounts.value.map((account) => account.id).join(","),
    () => void registerWith(session.accounts.value.map((account) => account.id)),
  );

  onScopeDispose(() => {
    for (const handle of handles) void handle.then((h) => h.remove());
  });
}
