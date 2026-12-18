<template>
  <section class="flex flex-col gap-4">
    <div class="flex flex-col gap-2">
      <p class="type-body-medium text-on-surface-variant">
        {{ t(controlling ? "assist.controlHint" : "assist.pointHint") }}
      </p>
      <M3Button
        :variant="controlling ? 'outlined' : 'filled'"
        :disabled="props.phase !== 'live' || props.control === 'asked'"
        @click="controlling ? emit('releaseControl') : emit('requestControl')"
      >
        <template #icon>
          <i-ms-back-hand-outline-rounded v-if="controlling" />
          <i-ms-touch-app-outline-rounded v-else />
        </template>
        {{ t(`assist.control.${props.control}`) }}
      </M3Button>
    </div>

    <template v-if="controlling">
      <form class="flex items-start gap-2" @submit.prevent="send">
        <M3TextField v-model="draft" class="flex-1" :label="t('assist.type')" value-dir="auto" />
        <M3IconButton
          type="submit"
          variant="filled"
          :label="t('assist.send')"
          :disabled="draft.length === 0"
        >
          <i-ms-send-rounded />
        </M3IconButton>
      </form>
      <div class="flex flex-wrap gap-2" role="group" :aria-label="t('assist.keys')">
        <M3Chip
          v-for="key in ASSIST_KEYS"
          :key="key"
          kind="assist"
          :label="t(`assist.key.${key}`)"
          @click="emit('key', key)"
        />
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ASSIST_KEYS, type AssistControl, type AssistKey } from "@capuchoo/core";
import type { AssistPhase } from "@capuchoo/replay";

/** Asking for control and giving it back; with it, typing and keys on the device. */
const props = defineProps<{ phase: AssistPhase; control: AssistControl }>();
const emit = defineEmits<{
  requestControl: [];
  releaseControl: [];
  type: [text: string];
  key: [key: AssistKey];
}>();
const { t } = useI18n();
const draft = ref("");
const controlling = computed(() => props.control === "granted");

function send(): void {
  if (!draft.value) return;
  emit("type", draft.value);
  draft.value = "";
}
</script>
