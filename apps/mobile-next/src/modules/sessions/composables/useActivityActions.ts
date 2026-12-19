import type { ResolvedFrame } from "@capuchoo/replay";
import { markRaw, type Component, type Ref } from "vue";
import CopyIcon from "~icons/material-symbols/content-copy-outline-rounded";
import SelectorIcon from "~icons/material-symbols/ads-click-rounded";
import StackIcon from "~icons/material-symbols/code-rounded";
import LinkIcon from "~icons/material-symbols/link-rounded";
import CurlIcon from "~icons/material-symbols/terminal-rounded";
import ResponseIcon from "~icons/material-symbols/data-object-rounded";
import { activityText, bestLocator, curlCommand, stackText } from "../utils/activityText";
import type { ActivityItem } from "./useSessionActivity";
import { useCopy } from "@/shared/composables/clipboard/useCopy";

export interface ActivityAction {
  key: string;
  label: string;
  icon: Component;
  disabled: boolean;
  run: () => void;
}

const ICONS = {
  copy: markRaw(CopyIcon),
  selector: markRaw(SelectorIcon),
  stack: markRaw(StackIcon),
  url: markRaw(LinkIcon),
  curl: markRaw(CurlIcon),
  response: markRaw(ResponseIcon),
};

/**
 * What a moment offers to copy, most useful first: a step's selector, an error's message and its
 * stack in source, a request's URL and the cURL that replays it. Each is an icon on the sheet, so
 * the label is what names it - to a screen reader and in the tooltip.
 */
export function useActivityActions(
  item: Ref<ActivityItem | null>,
  frames: Ref<readonly ResolvedFrame[] | null>,
) {
  const { t } = useI18n();
  const { copy } = useCopy();

  const action = (
    key: keyof typeof ICONS,
    label: string,
    what: string,
    text: () => string,
    disabled = false,
  ): ActivityAction => ({
    key,
    label,
    icon: ICONS[key],
    disabled,
    run: () => void copy(text(), what),
  });

  const actions = computed<ActivityAction[]>(() => {
    const current = item.value;
    if (!current) return [];
    switch (current.kind) {
      case "step":
        return [
          action("selector", t("replay.copy.selector"), t("replay.copy.what.selector"), () =>
            bestLocator(current.entry.step.target),
          ),
          action("copy", t("replay.copy.label"), t("replay.copy.what.label"), () =>
            activityText(current, null),
          ),
        ];
      case "error":
      case "warning":
      case "log": {
        const list = [
          action(
            "copy",
            t("replay.copy.message"),
            t("replay.copy.what.message"),
            () => current.entry.text,
          ),
        ];
        if (current.entry.stack)
          list.push(
            action(
              "stack",
              t("replay.copy.stack"),
              t("replay.copy.what.stack"),
              () => {
                const resolved = frames.value;
                const message = current.entry.text.split("\n", 1)[0] ?? "";
                return resolved && resolved.length > 0
                  ? stackText(message, resolved)
                  : (current.entry.stack ?? "");
              },
              frames.value === null,
            ),
          );
        return list;
      }
      case "request":
      case "call": {
        const list = [
          action("url", t("replay.copy.url"), t("replay.copy.what.url"), () => current.entry.url),
          action("curl", t("replay.copy.curl"), t("replay.copy.what.curl"), () =>
            curlCommand(current.entry),
          ),
        ];
        const body = current.entry.responseBody;
        if (body)
          list.push(
            action(
              "response",
              t("replay.copy.response"),
              t("replay.copy.what.response"),
              () => body,
            ),
          );
        return list;
      }
      case "route":
        return [
          action("copy", t("replay.copy.route"), t("replay.copy.what.route"), () => current.title),
        ];
      case "change":
        return [
          action("copy", t("replay.copy.changes"), t("replay.copy.what.changes"), () =>
            activityText(current, null),
          ),
        ];
    }
  });

  return { actions };
}
