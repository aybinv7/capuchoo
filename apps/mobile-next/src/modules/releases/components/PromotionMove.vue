<template>
  <li class="flex items-center gap-3 px-4 py-3">
    <div class="flex min-w-0 flex-1 flex-col gap-1" :class="{ 'opacity-60': !props.picked }">
      <span class="type-label-large text-on-surface-variant">
        {{ t(`builds.kind.${props.artefact.kind}`) }}
      </span>
      <span class="type-body-medium flex min-w-0 flex-wrap items-center gap-x-2">
        <span v-if="props.from" class="mono break-all text-on-surface-variant" dir="ltr">
          {{ artefactLabel(props.from) }}
        </span>
        <span v-else class="text-on-surface-variant">{{ t("promote.nothing") }}</span>
        <i-ms-arrow-right-alt-rounded
          class="size-5 shrink-0 text-on-surface-variant rtl:-scale-x-100"
          role="img"
          :aria-label="t('promote.becomes')"
        />
        <span class="mono font-semibold break-all text-on-surface" dir="ltr">
          {{ artefactLabel(props.artefact) }}
        </span>
      </span>
      <span v-if="props.refusal" class="type-body-small text-rec" role="alert">
        {{ props.refusal }}
      </span>
    </div>
    <M3Switch
      v-if="props.optional"
      icons
      :model-value="props.picked"
      :label="t('promote.include', { build: t(`builds.kind.${props.artefact.kind}`) })"
      @update:model-value="emit('pick', $event)"
    />
  </li>
</template>

<script setup lang="ts">
import { artefactLabel, type Artefact } from "../utils/artefact";

/** One build that moves: what the channel serves of its kind before and after, or why it may not. */
const props = defineProps<{
  artefact: Artefact;
  from: Artefact | null;
  picked: boolean;
  /** Offered only when another build moves too: leaving out the only one is not promoting. */
  optional: boolean;
  refusal: string | null;
}>();
const emit = defineEmits<{ pick: [on: boolean] }>();
const { t } = useI18n();
</script>
