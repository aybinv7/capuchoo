<template>
  <M3List variant="segmented" :label="t('person.title')">
    <M3ListItem v-if="props.owner.name" clickable @click="copyValue('name')">
      <template #leading>
        <MonogramTile :name="props.owner.name" />
      </template>
      <span class="type-title-medium break-words text-on-surface" dir="auto">
        {{ props.owner.name }}
      </span>
      <template #supporting>{{ t("person.name") }}</template>
      <template #trailing><i-ms-content-copy-outline-rounded class="size-5" /></template>
    </M3ListItem>
    <M3ListItem v-if="props.owner.email" clickable @click="copyValue('email')">
      <template #leading>
        <span class="flex size-10 items-center justify-center">
          <i-ms-mail-outline-rounded class="size-6" />
        </span>
      </template>
      <span class="type-body-large break-all text-on-surface" dir="ltr">
        {{ props.owner.email }}
      </span>
      <template #supporting>{{ t("person.email") }}</template>
      <template #trailing><i-ms-content-copy-outline-rounded class="size-5" /></template>
    </M3ListItem>
  </M3List>
</template>

<script setup lang="ts">
import MonogramTile from "@/shared/components/identity/MonogramTile.vue";
import { useCopy } from "@/shared/composables/clipboard/useCopy";
import type { DeviceOwner } from "@/shared/utils/device/deviceOwner";

/** Who is on a phone, as its app says: their name and email, each copied by a tap. */
const props = defineProps<{ owner: DeviceOwner }>();
const { t } = useI18n();
const { copy } = useCopy();

function copyValue(field: keyof DeviceOwner): void {
  const value = props.owner[field];
  if (value) void copy(value, t(`person.${field}`));
}
</script>
