<script setup lang="ts">
import type { SettingEffect } from "@capuchoo/core";
import { ArrowRight } from "@lucide/vue";
import EnvBadge from "@/shared/components/EnvBadge.vue";
import SettingValueText from "./SettingValueText.vue";

/** What each channel is served before and after a change; `kept` are those that stay as they are. */
const props = defineProps<{ effects: readonly SettingEffect[]; kept?: readonly string[] }>();
</script>

<template>
  <div class="space-y-2">
    <p v-if="props.effects.length === 0" class="text-muted-foreground text-sm">
      Nothing changes on any channel.
    </p>
    <ul v-else class="max-h-52 divide-y overflow-y-auto rounded-md border">
      <li
        v-for="effect in props.effects"
        :key="effect.channel"
        class="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-center gap-3 px-3 py-2"
      >
        <span class="flex min-w-0 items-center gap-2">
          <EnvBadge :environment="effect.environment" size="sm" />
          <span class="truncate font-mono text-xs">{{ effect.channel }}</span>
        </span>
        <span class="flex min-w-0 items-center justify-end gap-2">
          <SettingValueText :value="effect.from" quiet />
          <ArrowRight class="text-muted-foreground size-3.5 shrink-0" aria-label="becomes" />
          <SettingValueText :value="effect.to" />
        </span>
      </li>
    </ul>
    <p v-if="props.kept?.length" class="text-muted-foreground text-xs">
      {{ props.kept.join(", ") }} {{ props.kept.length === 1 ? "keeps its" : "keep their" }} own
      value.
    </p>
  </div>
</template>
