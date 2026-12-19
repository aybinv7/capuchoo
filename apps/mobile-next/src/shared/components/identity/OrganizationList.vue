<template>
  <M3List variant="segmented" inset :label="props.label">
    <M3ListItem
      v-for="org in props.organizations"
      :key="org.id"
      clickable
      :headline="org.name"
      :supporting="org.role ? t(`accounts.orgRole.${org.role}`) : undefined"
      :aria-current="org.id === props.currentId ? 'true' : undefined"
      @click="emit('choose', org.id)"
    >
      <template #leading>
        <MonogramTile :name="org.name" :selected="org.id === props.currentId" />
      </template>
      <template v-if="org.id === props.currentId" #trailing>
        <span class="type-label-medium flex items-center gap-1 text-on-surface">
          <i-ms-check-circle-rounded class="size-5 text-select" />
          {{ t("identity.current") }}
        </span>
      </template>
    </M3ListItem>
  </M3List>
</template>

<script setup lang="ts">
import type { Organization } from "@/domains/accounts/accounts.repository";
import MonogramTile from "./MonogramTile.vue";

/**
 * A server's organizations as one inset group, each with its square and your role in it; the one
 * in use says so in words as well as with the select signal. Tapping another switches to it.
 */
const props = defineProps<{
  organizations: readonly Organization[];
  currentId: string | null;
  label: string;
}>();
const emit = defineEmits<{ choose: [organizationId: string] }>();
const { t } = useI18n();
</script>
