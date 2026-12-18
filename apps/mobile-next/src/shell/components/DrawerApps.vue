<template>
  <M3List v-if="props.apps.length > 0" variant="standard" :label="t('drawer.apps')">
    <M3ListItem
      v-for="app in props.apps"
      :key="app.id"
      clickable
      :selected="app.id === props.selectedId"
      :headline="app.name"
      @click="emit('open', app.id)"
    >
      <template #leading>
        <img
          v-if="app.icon_url"
          :src="app.icon_url"
          alt=""
          class="size-9 rounded-md object-cover"
          loading="lazy"
          decoding="async"
        />
        <M3Shape
          v-else
          shape="square"
          class="size-9 rounded-md bg-surface-container-highest text-on-surface-variant"
        >
          <span class="type-title-small" aria-hidden="true">{{ app.name.charAt(0) }}</span>
        </M3Shape>
      </template>
      <template #supporting>
        <span class="mono type-label-small" dir="ltr">{{ app.bundle_id }}</span>
      </template>
    </M3ListItem>
  </M3List>
  <p v-else class="type-body-medium m-0 px-6 text-on-surface-variant">{{ props.emptyText }}</p>
</template>

<script setup lang="ts">
import type { App } from "@/domains/accounts/accounts.repository";

const props = defineProps<{ apps: App[]; selectedId: string | null; emptyText: string }>();
const emit = defineEmits<{ open: [appId: string] }>();
const { t } = useI18n();
</script>
