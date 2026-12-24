<template>
  <M3TimelineItem
    :title="title"
    :time="time"
    :supporting="line.note ?? undefined"
    :state="props.latest ? 'current' : 'done'"
    :state-label="props.latest ? t('config.history.latest') : undefined"
  >
    <span v-if="line.to" class="type-body-medium mt-1 flex">
      <ValueMove
        v-if="line.from"
        :from="line.from.follows ? null : line.from.value"
        :from-default="line.from.follows"
        :to="line.to.follows ? null : line.to.value"
        :to-default="line.to.follows"
      />
      <ValueText
        v-else
        class="line-clamp-2 font-semibold text-on-surface"
        :value="line.to.follows ? null : line.to.value"
        :follows="line.to.follows"
      />
    </span>
  </M3TimelineItem>
</template>

<script setup lang="ts">
import type { SettingChange } from "@/domains/appSettings/appSettings.mappers";
import { formatRelative } from "@/shared/utils/format/format";
import { changeLine } from "../../utils/config/changeLine";
import ValueMove from "./ValueMove.vue";
import ValueText from "./ValueText.vue";

/** One change of a setting: what it was about, from what to what, when and by whom. */
const props = defineProps<{ change: SettingChange; latest: boolean }>();
const { t, locale } = useI18n();
const line = computed(() => changeLine(props.change));

const title = computed(() => {
  const { what, channel, fields } = line.value;
  if (what === "value") return channel ?? t("config.default");
  if (what === "edited" && fields.length > 0)
    return t("config.history.editedFields", {
      fields: fields.map((field) => t(`config.history.fields.${field}`)).join(", "),
    });
  return t(`config.history.${what}`);
});

const time = computed(() => {
  const when = formatRelative(props.change.at, locale.value);
  const who = props.change.by ?? (props.change.withKey ? t("config.history.withKey") : null);
  return who ? `${when} · ${who}` : when;
});
</script>
