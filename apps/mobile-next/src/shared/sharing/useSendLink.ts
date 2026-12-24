import type { ShareLink } from "@/domains/sharing/sharing.repository";
import { useCopy } from "@/shared/composables/clipboard/useCopy";
import { useSystemShare } from "@/shared/composables/share/useSystemShare";

/** Puts a link in someone's hands: the system share sheet with one line of context, or a copy. */
export function useSendLink() {
  const { t } = useI18n();
  const { share } = useSystemShare();
  const { copy } = useCopy();

  async function send(link: Pick<ShareLink, "url">, appName: string): Promise<void> {
    if (!link.url) return;
    await share({
      title: t("share.link.title", { app: appName }),
      text: t("share.link.message", { app: appName }),
      url: link.url,
    });
  }

  async function copyLink(link: Pick<ShareLink, "url">): Promise<void> {
    if (link.url) await copy(link.url, t("share.link.what"));
  }

  return { send, copy: copyLink };
}
