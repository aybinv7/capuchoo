<template>
  <section class="flex flex-col gap-2" aria-live="polite">
    <h3 class="type-title-small-emphasized m-0 text-primary">{{ t("config.effects.title") }}</h3>
    <ul
      v-if="props.effects.length > 0"
      class="m-0 flex list-none flex-col divide-y divide-outline-variant overflow-hidden rounded-lg bg-surface-container p-0"
    >
      <li
        v-for="effect in props.effects"
        :key="effect.channel"
        class="type-body-medium flex flex-col gap-1 px-4 py-3"
      >
        <span class="flex min-w-0 items-center gap-2">
          <EnvironmentTag :environment="effect.environment" />
          <span class="mono truncate text-on-surface" dir="ltr">{{ effect.channel }}</span>
        </span>
        <ValueMove :from="effect.from" :to="effect.to" />
      </li>
    </ul>
    <p v-else class="type-body-medium m-0 text-on-surface-variant">
      {{ t("config.effects.none") }}
    </p>
    <p v-if="props.kept?.length" class="type-body-small m-0 text-on-surface-variant">
      {{ t("config.effects.kept", { channels: props.kept.join(", ") }, props.kept.length) }}
    </p>
  </section>
</template>

<script setup lang="ts">
import type { SettingEffect } from "@capuchoo/core";
import EnvironmentTag from "@/shared/components/catalog/EnvironmentTag.vue";
import ValueMove from "./ValueMove.vue";

/** What phones on each channel get before and after; `kept` are the channels that stay as they are. */
const props = defineProps<{ effects: readonly SettingEffect[]; kept?: readonly string[] }>();
const { t } = useI18n();
</script>
