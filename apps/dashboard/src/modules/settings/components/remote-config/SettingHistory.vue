<script setup lang="ts">
import { ArrowRight } from "@lucide/vue";
import { computed } from "vue";
import { Skeleton } from "@/components/ui/skeleton";
import ErrorNotice from "@/shared/components/ErrorNotice.vue";
import RelativeTime from "@/shared/components/RelativeTime.vue";
import { useSettingHistory } from "../../composables/useSettingHistory";
import { changeWords } from "../../lib/remote-config/change-words";

const props = defineProps<{ appId: string; settingKey: string }>();

const history = useSettingHistory(
  () => props.appId,
  () => props.settingKey,
);
const lines = computed(() =>
  (history.data.value ?? []).map((entry) => ({
    ...changeWords(entry),
    id: entry.id,
    at: entry.at,
    who: `${entry.by ?? "someone"}${entry.with_key ? ", with an API key" : ""}`,
  })),
);
</script>

<template>
  <ErrorNotice
    v-if="history.error.value"
    :error="history.error.value"
    :retry="() => history.refetch()"
  />
  <Skeleton v-else-if="history.isPending.value" class="h-24 w-full" />
  <ol v-else class="divide-y">
    <li v-for="line in lines" :key="line.id" class="space-y-0.5 py-2.5 first:pt-0">
      <div class="flex items-baseline justify-between gap-3 text-sm">
        <span class="flex min-w-0 items-center gap-1.5">
          <span class="shrink-0 font-medium">{{ line.title }}</span>
          <span v-if="line.from !== null" class="text-muted-foreground truncate">{{
            line.from
          }}</span>
          <ArrowRight
            v-if="line.from !== null"
            class="text-muted-foreground size-3 shrink-0"
            aria-label="to"
          />
          <span v-if="line.to !== null" class="truncate">{{ line.to }}</span>
        </span>
        <span class="text-muted-foreground shrink-0 text-xs"
          ><RelativeTime :value="line.at"
        /></span>
      </div>
      <p class="text-muted-foreground truncate text-xs">{{ line.who }}</p>
      <p v-if="line.note" class="text-xs text-pretty">{{ line.note }}</p>
    </li>
  </ol>
</template>
