<template>
  <span ref="anchor" class="inline-flex">
    <M3Chip
      kind="filter"
      :label="props.selectedLabel ?? props.label"
      :selected="props.selectedLabel !== null"
      :disabled="props.options.length === 0"
      @click="open = true"
      @update:selected="open = true"
    >
      <template #icon>
        <i-ms-arrow-drop-down-rounded class="size-[18px]" />
      </template>
    </M3Chip>
  </span>
  <M3Menu v-model:open="open" :anchor="anchor" :label="props.label">
    <M3MenuItem
      :label="props.anyLabel"
      :selected="props.selectedLabel === null"
      checkable
      @select="emit('choose', null)"
    />
    <M3MenuItem
      v-for="option in props.options"
      :key="option.value"
      :label="option.label"
      :trailing-text="option.count === undefined ? undefined : String(option.count)"
      :selected="option.value === props.value"
      checkable
      @select="emit('choose', option.value)"
    />
  </M3Menu>
</template>

<script setup lang="ts">
export interface FilterOption {
  value: string;
  label: string;
  /** How many rows the choice keeps, where that is known. */
  count?: number;
}

/**
 * One way to narrow a list, as a chip that names what it is set to and opens its choices, each
 * with how many rows it keeps. "Any" clears it.
 */
const props = defineProps<{
  label: string;
  anyLabel: string;
  options: FilterOption[];
  value: string | null;
  selectedLabel: string | null;
}>();
const emit = defineEmits<{ choose: [value: string | null] }>();
const anchor = useTemplateRef<HTMLElement>("anchor");
const open = ref(false);
</script>
