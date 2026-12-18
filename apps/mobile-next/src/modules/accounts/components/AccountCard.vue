<template>
  <section
    class="bevel mx-4 overflow-hidden rounded-xl"
    :class="props.group.active ? 'bg-surface-container-high' : 'bg-surface-container-low'"
  >
    <header class="flex items-center gap-3 py-3 ps-4 pe-2">
      <M3Shape
        :shape="props.group.active ? 'cookie9Sided' : 'circle'"
        class="size-10 shrink-0"
        :class="
          props.group.active
            ? 'bg-select-container text-on-select-container'
            : 'bg-surface-container-highest text-on-surface-variant'
        "
      >
        <span class="mono type-title-small" aria-hidden="true">{{ initial }}</span>
      </M3Shape>
      <div class="min-w-0 flex-1">
        <p class="mono type-title-small m-0 truncate text-on-surface" dir="ltr">
          {{ props.group.host }}
        </p>
        <p class="type-body-small m-0 truncate text-on-surface-variant" dir="ltr">
          {{ props.group.account.email }}
        </p>
      </div>
      <M3LoadingIndicator v-if="props.syncing" :label="t('accounts.syncing')" class="size-6" />
      <M3IconButton
        :label="t('accounts.actions', { host: props.group.host })"
        @click="emit('menu')"
      >
        <i-ms-more-vert-rounded />
      </M3IconButton>
    </header>

    <div
      v-if="props.group.account.needs_sign_in"
      class="mx-3 mb-3 flex items-center gap-3 rounded-lg bg-warning-container px-3 py-2 text-on-warning-container"
      role="status"
    >
      <i-ms-key-off-outline-rounded class="size-5 shrink-0" />
      <p class="type-body-small m-0 flex-1">{{ t("accounts.expired") }}</p>
      <M3Button variant="text" size="xs" @click="emit('signInAgain')">
        {{ t("accounts.signInAgain") }}
      </M3Button>
    </div>

    <M3List
      v-if="props.group.organizations.length > 0"
      variant="standard"
      :label="props.group.host"
    >
      <M3ListItem
        v-for="org in props.group.organizations"
        :key="org.id"
        clickable
        :selected="isCurrent(org.id)"
        :headline="org.name"
        :supporting="org.role ? t(`accounts.orgRole.${org.role}`) : undefined"
        @click="emit('choose', org.id)"
      >
        <template #leading><i-ms-corporate-fare-rounded /></template>
        <template v-if="isCurrent(org.id)" #trailing>
          <i-ms-check-rounded class="text-primary" />
        </template>
      </M3ListItem>
    </M3List>
    <p v-else class="type-body-small m-0 px-4 pb-4 text-on-surface-variant">
      {{ t("accounts.noOrganizations") }}
    </p>
  </section>
</template>

<script setup lang="ts">
import type { AccountGroup } from "../composables/useAccounts";

/**
 * One server and the organizations this account reaches on it. The active organization carries
 * the check; tapping another switches to it without a sign-in, because the token is the user's on
 * that server, not the organization's.
 */
const props = defineProps<{
  group: AccountGroup;
  organizationId: string | null;
  syncing: boolean;
}>();
const emit = defineEmits<{ choose: [organizationId: string]; menu: []; signInAgain: [] }>();
const { t } = useI18n();

const initial = computed(() => props.group.host.charAt(0).toUpperCase());

function isCurrent(organizationId: string): boolean {
  return props.group.active && props.organizationId === organizationId;
}
</script>
