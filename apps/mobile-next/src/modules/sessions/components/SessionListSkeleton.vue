<template>
  <M3Skeleton :label="t('sessions.loading')" class="flex flex-col gap-1 px-4 pt-2">
    <div v-for="index in props.rows" :key="index" class="flex items-center gap-4 py-3">
      <M3SkeletonBlock width="40px" height="40px" shape="circle" />
      <div class="flex flex-1 flex-col gap-2">
        <M3SkeletonBlock :width="`${55 + ((index * 17) % 30)}%`" height="16px" />
        <M3SkeletonBlock :width="`${35 + ((index * 11) % 25)}%`" height="12px" />
      </div>
      <M3SkeletonBlock width="44px" height="14px" />
    </div>
  </M3Skeleton>
</template>

<script setup lang="ts">
/** The shape of a session list while it loads, so the page opens at once and fills in place. */
const props = withDefaults(defineProps<{ rows?: number }>(), { rows: 8 });
const { t } = useI18n();
</script>
