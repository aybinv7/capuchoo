<template>
  <AppPage :title="t('downloads.title')" name="downloads" back>
    <EmptyState
      shape="arch"
      :headline="t('downloads.empty.headline')"
      :text="t('downloads.empty.text')"
    >
      <template #icon><i-ms-download-rounded class="size-10" /></template>
    </EmptyState>
  </AppPage>
</template>

<script setup lang="ts">
const { t } = useI18n();
</script>
