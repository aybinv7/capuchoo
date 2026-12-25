<template>
  <div class="flex flex-col gap-2">
    <article
      v-for="child in props.children"
      :key="child.id"
      class="overflow-hidden rounded-xl bg-surface-container"
    >
      <button
        v-ripple
        type="button"
        class="run-deploy m3-state flex w-full items-center gap-3 px-4 py-3 text-start"
        :aria-expanded="open.has(child.id)"
        @click="toggle(child.id)"
      >
        <RunStatusBadge :status="child.status" size="l" />
        <span class="flex min-w-0 flex-1 flex-col">
          <span class="type-title-small truncate text-on-surface">
            {{ t(`runs.kind.${child.kind}`) }}
            <span v-if="child.version_name" class="mono" dir="ltr">{{ child.version_name }}</span>
          </span>
          <span class="type-label-medium truncate text-on-surface-variant">
            {{ child.channel_name ? `→ ${child.channel_name}` : t("runs.noChannel") }}
          </span>
        </span>
        <i-ms-expand-more-rounded
          class="run-deploy__chevron size-5 text-on-surface-variant"
          :class="{ 'run-deploy__chevron--open': open.has(child.id) }"
        />
      </button>
      <div v-if="open.has(child.id)" class="flex flex-col gap-2 px-4 pb-3">
        <p
          v-if="child.error"
          class="mono type-body-small m-0 rounded-md bg-rec-container px-3 py-2 break-words text-on-rec-container"
          dir="ltr"
        >
          {{ child.error }}
        </p>
        <RunSteps v-if="child.events.length > 0" :events="child.events" />
        <p v-else class="type-body-small m-0 text-on-surface-variant">{{ t("runs.noSteps") }}</p>
      </div>
    </article>
  </div>
</template>

<script setup lang="ts">
import { vRipple } from "@cavulsqa/m3e-vue";
import type { ServerBuildChild } from "@/shared/api/builds.types";
import RunStatusBadge from "./RunStatusBadge.vue";
import RunSteps from "./RunSteps.vue";

/**
 * The deploys a pipeline ran - an OTA bundle to staging, an APK to production - each opening to
 * the steps it reported. One that failed starts open.
 */
const props = defineProps<{ children: readonly ServerBuildChild[] }>();
const { t } = useI18n();
const open = ref(new Set<string>());

watch(
  () => props.children.filter((child) => child.status === "failed").map((child) => child.id),
  (failed) => {
    if (failed.length > 0) open.value = new Set([...open.value, ...failed]);
  },
  { immediate: true },
);

function toggle(id: string): void {
  const next = new Set(open.value);
  if (!next.delete(id)) next.add(id);
  open.value = next;
}
</script>

<style scoped>
.run-deploy {
  border: 0;
  background: transparent;
  font: inherit;
  color: inherit;
  cursor: pointer;
}
.run-deploy__chevron {
  transition: rotate var(--md-sys-motion-spring-fast-spatial-duration)
    var(--md-sys-motion-spring-fast-spatial);
}
.run-deploy__chevron--open {
  rotate: 180deg;
}
</style>
