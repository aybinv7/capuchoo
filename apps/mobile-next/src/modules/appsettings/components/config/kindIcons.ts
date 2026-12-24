import type { SettingKind } from "@capuchoo/core";
import { markRaw, type Component } from "vue";
import BooleanIcon from "~icons/material-symbols/toggle-on-outline-rounded";
import ChoiceIcon from "~icons/material-symbols/format-list-bulleted-rounded";
import IntegerIcon from "~icons/material-symbols/123-rounded";
import TextIcon from "~icons/material-symbols/text-fields-rounded";

export const KIND_ICONS: Record<SettingKind, Component> = {
  boolean: markRaw(BooleanIcon),
  integer: markRaw(IntegerIcon),
  choice: markRaw(ChoiceIcon),
  text: markRaw(TextIcon),
};
