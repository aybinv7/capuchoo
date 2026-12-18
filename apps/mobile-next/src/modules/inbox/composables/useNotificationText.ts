import type { InboxItem } from "./useInbox";

/**
 * A notification in the reader's language, rebuilt from its payload rather than the English the
 * server stored - the same choice the phone makes for a push, through the Android string keys.
 */
export function useNotificationText() {
  const { t } = useI18n();

  return (item: InboxItem): { title: string; body: string } => {
    const data = item.data;
    const app = data.app_name ?? "";
    const version = data.version ?? "";
    const channel = data.channel ?? "";
    const actor = data.actor ?? "";
    switch (item.entry.kind) {
      case "build":
        return {
          title: t("inbox.kinds.build.title", { app, version }),
          body: channel
            ? t("inbox.kinds.build.bodyChannel", { channel })
            : t("inbox.kinds.build.body"),
        };
      case "delivery":
        return {
          title: t("inbox.kinds.delivery.title", { app, version, channel }),
          body: actor ? t("inbox.kinds.by", { actor }) : t("inbox.kinds.delivery.body"),
        };
      case "rollback":
        return {
          title: t("inbox.kinds.rollback.title", { channel, version }),
          body: actor ? t("inbox.kinds.by", { actor }) : app,
        };
      case "paused":
        return {
          title: t("inbox.kinds.paused.title", { channel }),
          body: actor ? t("inbox.kinds.by", { actor }) : app,
        };
      case "resumed":
        return {
          title: t("inbox.kinds.resumed.title", { channel }),
          body: actor ? t("inbox.kinds.by", { actor }) : app,
        };
      default:
        return { title: t("inbox.kinds.other"), body: app };
    }
  };
}
