import { markRaw } from "vue";
import CopyIcon from "~icons/material-symbols/content-copy-outline-rounded";
import OffIcon from "~icons/material-symbols/link-off-rounded";
import SendIcon from "~icons/material-symbols/share-outline-rounded";
import type { ShareLink } from "@/domains/sharing/sharing.repository";
import { useAccess } from "@/shared/access/useAccess";
import { appShare } from "@/shared/sharing/appShare";
import { useSendLink } from "@/shared/sharing/useSendLink";
import { useShareLinks } from "@/shared/sharing/useShareLinks";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

const icons = {
  send: markRaw(SendIcon),
  copy: markRaw(CopyIcon),
  off: markRaw(OffIcon),
};

/** The links of the app in context, and what can be done with one: send, copy or turn it off. */
export function useAppShareLinks() {
  const { t } = useI18n();
  const { app } = useWorkspace();
  const access = useAccess();
  const sheet = useActionSheet();
  const sender = useSendLink();
  const allowed = computed(() => access.allows("developer"));
  const links = useShareLinks(() =>
    app.value && allowed.value ? { accountId: app.value.accountId, appId: app.value.id } : null,
  );

  async function manage(link: ShareLink): Promise<void> {
    const choice = await sheet.open({
      title: t("share.links.manage"),
      supporting: link.url ?? t("share.links.hidden"),
      groups: [
        {
          items: [
            { id: "send", label: t("share.link.send"), icon: icons.send, disabled: !link.url },
            { id: "copy", label: t("share.link.copy"), icon: icons.copy, disabled: !link.url },
          ],
        },
        {
          items: [
            { id: "off", label: t("share.off.confirm"), icon: icons.off, tone: "destructive" },
          ],
        },
      ],
    });
    if (choice === "send" && app.value) await sender.send(link, app.value.name);
    else if (choice === "copy") await sender.copy(link);
    else if (choice === "off") await links.turnOff(link);
  }

  function share(): void {
    if (app.value)
      appShare.open({ accountId: app.value.accountId, appId: app.value.id, nativeId: null });
  }

  return { ...links, app, allowed, manage, share };
}
