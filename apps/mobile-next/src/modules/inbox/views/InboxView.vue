<template>
  <AppPage :title="t('inbox.title')" name="inbox" back>
    <EmptyState
      shape="softBurst"
      :headline="t('inbox.empty.headline')"
      :text="t('inbox.empty.text')"
    >
      <template #icon><i-ms-inbox-outline-rounded class="size-10" /></template>
    </EmptyState>
  </AppPage>
</template>

<script setup lang="ts">
const { t } = useI18n();
</script>
