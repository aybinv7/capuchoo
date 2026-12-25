<template>
  <div
    class="flex flex-col gap-4 rounded-xs bg-surface-container-low px-4 py-4 first:rounded-t-lg last:rounded-b-lg"
  >
    <div class="flex items-center gap-3">
      <span class="text-on-surface-variant [&>svg]:size-6"><i-ms-palette-outline-rounded /></span>
      <div class="flex min-w-0 flex-col">
        <span class="type-body-large text-on-surface">{{ props.label }}</span>
        <span class="type-body-medium text-on-surface-variant">{{ props.supporting }}</span>
      </div>
    </div>
    <div role="radiogroup" :aria-label="props.label" class="grid grid-cols-5 gap-2">
      <button
        v-for="option in props.options"
        :key="option.value"
        v-ripple
        type="button"
        role="radio"
        :aria-checked="model === option.value"
        :aria-label="option.label"
        class="m3-state flex w-full min-w-0 flex-col items-center gap-1.5 rounded-md py-1"
        @click="choose(option.value)"
      >
        <span
          class="relative grid size-12 grid-rows-2 overflow-hidden outline-offset-2 transition-[border-radius] duration-spring-fast ease-fast-spatial"
          :class="
            model === option.value
              ? 'rounded-lg outline-2 outline-on-surface outline-solid'
              : 'rounded-full'
          "
        >
          <span :style="{ backgroundColor: option.swatch.primary }" />
          <span class="grid grid-cols-2">
            <span :style="{ backgroundColor: option.swatch.container }" />
            <span :style="{ backgroundColor: option.swatch.surface }" />
          </span>
          <span
            v-if="model === option.value"
            class="absolute inset-0 grid place-items-center"
            aria-hidden="true"
          >
            <span class="grid size-6 place-items-center rounded-full bg-surface text-on-surface">
              <i-ms-check-rounded class="size-4" />
            </span>
          </span>
        </span>
        <span
          class="type-label-medium w-full truncate text-center"
          :class="model === option.value ? 'text-on-surface' : 'text-on-surface-variant'"
          >{{ option.label }}</span
        >
      </button>
    </div>
  </div>
</template>

<script setup lang="ts" generic="V extends string">
import type { PaletteOption } from "../types";

/**
 * The palettes as swatches, the way Android's own style picker shows them: the accent over its
 * container and the paper it sits on, each painted in the mode on screen now, so what is picked is
 * what appears.
 */
const props = defineProps<{
  label: string;
  supporting: string;
  options: readonly PaletteOption<V>[];
}>();
const model = defineModel<V>({ required: true });
const haptics = useHaptics();

function choose(value: V) {
  if (model.value === value) return;
  haptics.tick();
  model.value = value;
}
</script>
