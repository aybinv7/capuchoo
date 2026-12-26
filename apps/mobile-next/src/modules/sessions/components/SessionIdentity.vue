<template>
  <button
    v-ripple
    type="button"
    class="session-identity m3-state flex w-full min-w-0 items-center justify-center gap-2 px-6 text-on-surface"
    :aria-label="`${t('replay.facts')}: ${spoken}`"
    aria-haspopup="dialog"
    @click="emit('open')"
  >
    <i-ms-person-outline-rounded
      v-if="props.person"
      class="size-5 shrink-0 text-on-surface-variant"
    />
    <i-ms-phone-android-outline-rounded v-else class="size-5 shrink-0 text-on-surface-variant" />
    <span class="type-title-small min-w-0 truncate" dir="auto">
      {{ props.person ?? props.phone }}
    </span>
    <span
      v-if="props.person"
      class="type-label-medium min-w-0 truncate text-on-surface-variant"
      dir="auto"
    >
      {{ props.phone }}
    </span>
  </button>
</template>

<script setup lang="ts">
import { vRipple } from "@cavulsqa/m3e-vue";
import { ownedDeviceLabel } from "@/shared/utils/device/deviceOwner";

/**
 * Whose session is playing, always in view under the replay rather than over the recorded screen;
 * a tap opens the session's details.
 */
const props = defineProps<{ person: string | null; phone: string }>();
const emit = defineEmits<{ open: [] }>();
const { t } = useI18n();
const spoken = computed(() => ownedDeviceLabel(props.person, props.phone));
</script>

<style scoped>
.session-identity {
  border: 0;
  min-height: 44px;
  background: none;
  font: inherit;
  cursor: pointer;
}
</style>
