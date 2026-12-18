<template>
  <section class="bevel mx-3 flex items-center gap-3 rounded-xl bg-surface-container-high p-3">
    <M3Shape
      shape="cookie6Sided"
      class="size-11 shrink-0 bg-select-container text-on-select-container"
    >
      <i-ms-dns-outline-rounded class="size-6" />
    </M3Shape>
    <div class="min-w-0 flex-1">
      <p class="type-title-small m-0 truncate text-on-surface">{{ t("drawer.account.none") }}</p>
      <p class="type-body-small m-0 truncate text-on-surface-variant">
        {{ t("drawer.account.hint") }}
      </p>
    </div>
    <M3IconButton variant="tonal" :label="t('drawer.account.add')" @click="emit('add')">
      <i-ms-add-rounded />
    </M3IconButton>
  </section>
</template>

<script setup lang="ts">
/**
 * The drawer's head: which server and organization the app is looking at. One tap switches them
 * once sign-in lands; for now it is the way in.
 */
const emit = defineEmits<{ add: [] }>();
const { t } = useI18n();
</script>
