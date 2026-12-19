<template>
  <M3BottomSheet
    :open="props.icon !== null"
    :title="t('appIcon.previewTitle')"
    :label="t('appIcon.previewTitle')"
    @update:open="!$event && emit('cancel')"
  >
    <div v-if="props.icon" class="flex flex-col gap-5 px-6 pb-2">
      <p class="type-body-medium m-0 text-on-surface-variant">{{ t("appIcon.previewLead") }}</p>
      <div class="flex items-end justify-center gap-6 py-2">
        <figure class="m-0 flex flex-col items-center gap-2">
          <img :src="props.icon.url" alt="" class="size-24 rounded-[28%] object-cover shadow-2" />
          <figcaption class="type-label-small text-on-surface-variant">
            {{ t("appIcon.asLauncher") }}
          </figcaption>
        </figure>
        <figure class="m-0 flex flex-col items-center gap-2">
          <img :src="props.icon.url" alt="" class="size-16 rounded-full object-cover" />
          <figcaption class="type-label-small text-on-surface-variant">
            {{ t("appIcon.asRound") }}
          </figcaption>
        </figure>
        <figure class="m-0 flex flex-col items-center gap-2">
          <img :src="props.icon.url" alt="" class="size-9 rounded-md object-cover" />
          <figcaption class="type-label-small text-on-surface-variant">
            {{ t("appIcon.asList") }}
          </figcaption>
        </figure>
      </div>
      <p class="mono type-label-small m-0 text-center text-on-surface-variant" dir="ltr">
        {{ props.icon.side }}×{{ props.icon.side }} · WebP · {{ kib }} KiB
      </p>
    </div>
    <template #footer>
      <div class="flex gap-2 px-4 pb-4">
        <M3Button
          variant="text"
          size="s"
          class="flex-1"
          :disabled="props.busy"
          @click="emit('again')"
        >
          {{ t("appIcon.chooseAnother") }}
        </M3Button>
        <M3Button
          variant="filled"
          size="s"
          class="flex-1"
          :disabled="props.busy"
          @click="emit('use')"
        >
          <M3LoadingIndicator v-if="props.busy" :label="t('appIcon.uploading')" class="size-5" />
          <span v-else>{{ t("appIcon.use") }}</span>
        </M3Button>
      </div>
    </template>
  </M3BottomSheet>
</template>

<script setup lang="ts">
import type { SquareIcon } from "../utils/squareIcon";

/** The squared image in the three places it will show - launcher, a round mask, a list row. */
const props = defineProps<{ icon: SquareIcon | null; busy: boolean }>();
const emit = defineEmits<{ use: []; again: []; cancel: [] }>();
const { t } = useI18n();
const kib = computed(() => Math.max(1, Math.round((props.icon?.bytes.length ?? 0) / 1024)));
</script>
