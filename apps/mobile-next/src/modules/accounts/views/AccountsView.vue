<template>
  <AppPage :title="t('accounts.title')" name="accounts" back>
    <EmptyState
      shape="cookie6Sided"
      :headline="t('accounts.empty.headline')"
      :text="t('accounts.empty.text')"
    >
      <template #icon><i-ms-dns-outline-rounded class="size-10" /></template>
    </EmptyState>
  </AppPage>
</template>

<script setup lang="ts">
const { t } = useI18n();
</script>
