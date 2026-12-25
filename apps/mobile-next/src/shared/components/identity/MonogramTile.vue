<template>
  <span
    class="monogram bevel inline-flex shrink-0 items-center justify-center overflow-hidden"
    :class="[
      SIZES[props.size],
      props.selected
        ? 'bg-select-container text-on-select-container'
        : 'bg-surface-container-highest text-on-surface',
    ]"
    aria-hidden="true"
  >
    <img
      v-if="props.image"
      :src="props.image"
      alt=""
      class="size-full object-cover"
      loading="lazy"
      decoding="async"
    />
    <span v-else class="monogram__letter">{{ letter }}</span>
  </span>
</template>

<script setup lang="ts">
const SIZES = {
  s: "size-8 rounded-[10px] type-label-large",
  m: "size-10 rounded-[12px] type-title-medium",
  l: "size-12 rounded-[14px] type-title-large",
  xl: "size-15 rounded-[18px] type-headline-small",
} as const;

/**
 * The square face of an organization, an app or a server: its picture when it has one, otherwise
 * its first letter, with the Bench bevel. One shape for every "thing you belong to", so the drawer,
 * the switcher and the servers page read as one family; selection is the select signal, nothing else.
 */
const props = withDefaults(
  defineProps<{
    name: string;
    image?: string | null;
    size?: keyof typeof SIZES;
    selected?: boolean;
  }>(),
  { image: null, size: "m", selected: false },
);

const letter = computed(() => {
  const match = props.name.trim().match(/[\p{L}\p{N}]/u);
  return (match?.[0] ?? "?").toLocaleUpperCase();
});
</script>

<style scoped>
.monogram__letter {
  font-weight: 600;
  line-height: 1;
}
</style>
