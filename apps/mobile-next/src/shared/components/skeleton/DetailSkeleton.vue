<template>
  <M3Skeleton :label="props.label" class="flex flex-col gap-6 px-4 pt-2">
    <div class="flex items-center gap-4 px-2">
      <M3SkeletonBlock width="56px" height="56px" shape="rounded" />
      <div class="flex flex-1 flex-col gap-2">
        <M3SkeletonBlock width="60%" height="20px" />
        <M3SkeletonBlock width="38%" height="14px" />
      </div>
    </div>
    <div v-if="props.tiles > 0" class="grid grid-cols-2 gap-2">
      <M3SkeletonBlock v-for="index in props.tiles" :key="index" height="84px" shape="rounded" />
    </div>
    <div class="flex flex-col gap-2">
      <M3SkeletonBlock width="32%" height="14px" class="ms-2" />
      <M3SkeletonBlock v-for="index in props.rows" :key="index" height="64px" shape="rounded" />
    </div>
  </M3Skeleton>
</template>

<script setup lang="ts">
/**
 * The shape of a detail page while it loads: the heading, a grid of tiles, a section of rows. The
 * page is there the moment it is tapped; its facts fill in where they will stay.
 */
const props = withDefaults(defineProps<{ label: string; tiles?: number; rows?: number }>(), {
  tiles: 4,
  rows: 3,
});
</script>
