<template>
  <div class="flex flex-col gap-2">
    <article
      v-for="child in props.deploys"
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
        <RunSteps v-if="child.steps.length > 0" :steps="child.steps" />
        <p v-else class="type-body-small m-0 text-on-surface-variant">{{ t("runs.noSteps") }}</p>
      </div>
    </article>
  </div>
</template>

<script setup lang="ts">
import { vRipple } from "@cavulsqa/m3e-vue";
import type { RunDeploy } from "@/domains/builds/runParts";
import { useOpenRows } from "../composables/useOpenRows";
import RunStatusBadge from "./RunStatusBadge.vue";
import RunSteps from "./RunSteps.vue";

/**
 * The deploys a pipeline ran - an OTA bundle to staging, an APK to production - each opening to
 * its steps. One that failed or is under way starts open, since that is the one to read.
 */
const props = defineProps<{ deploys: readonly RunDeploy[] }>();
const { t } = useI18n();
const { open, toggle } = useOpenRows(() =>
  props.deploys
    .filter((child) => child.status === "failed" || child.status === "running")
    .map((child) => child.id),
);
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
