<template>
  <span
    class="mono type-label-small inline-flex h-5 items-center rounded-xs px-1.5 uppercase"
    :class="TONES[props.environment ?? 'none']"
  >
    {{ props.environment ? t(`environments.${props.environment}`) : t("environments.none") }}
  </span>
</template>

<script setup lang="ts">
/**
 * A flavour or channel environment, in the signal that says how much it matters: dev is a
 * selection, staging a mark to look at, prod what is live. Untagged artefacts stay neutral.
 */
const props = defineProps<{ environment: "dev" | "staging" | "prod" | null }>();
const { t } = useI18n();

const TONES = {
  dev: "bg-select-container text-on-select-container",
  staging: "bg-mark-container text-on-mark-container",
  prod: "bg-live-container text-on-live-container",
  none: "bg-surface-container-highest text-on-surface-variant",
} as const;
</script>
