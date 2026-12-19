<template>
  <section class="flex flex-col gap-2" :aria-label="props.group.host">
    <header class="flex items-center gap-3 ps-6 pe-3">
      <span
        class="bevel flex size-12 shrink-0 items-center justify-center rounded-[14px]"
        :class="
          props.group.active
            ? 'bg-select-container text-on-select-container'
            : 'bg-surface-container-highest text-on-surface-variant'
        "
        aria-hidden="true"
      >
        <i-ms-dns-rounded class="size-6" />
      </span>
      <div class="min-w-0 flex-1">
        <p class="flex items-center gap-2 m-0">
          <span class="mono type-title-small truncate text-on-surface" dir="ltr">{{
            props.group.host
          }}</span>
          <span
            v-if="props.group.active"
            class="type-label-small shrink-0 rounded-full bg-select-container px-2 text-on-select-container"
          >
            {{ t("accounts.inUse") }}
          </span>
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

    <M3List
      v-if="props.group.account.needs_sign_in"
      variant="segmented"
      inset
      :label="t('accounts.expired')"
    >
      <M3ListItem
        clickable
        class="bg-warning-container text-on-warning-container"
        :headline="t('accounts.signInAgain')"
        :supporting="t('accounts.expired')"
        @click="emit('signInAgain')"
      >
        <template #leading><i-ms-key-off-outline-rounded /></template>
        <template #trailing><i-ms-chevron-right-rounded class="rtl:-scale-x-100" /></template>
      </M3ListItem>
    </M3List>

    <OrganizationList
      v-if="props.group.organizations.length > 0"
      :organizations="props.group.organizations"
      :current-id="props.group.active ? props.organizationId : null"
      :label="props.group.host"
      @choose="emit('choose', $event)"
    />
    <p v-else class="type-body-small m-0 px-6 text-on-surface-variant">
      {{ t("accounts.noOrganizations") }}
    </p>
  </section>
</template>

<script setup lang="ts">
import OrganizationList from "@/shared/components/identity/OrganizationList.vue";
import type { AccountGroup } from "../composables/useAccounts";

/**
 * One server: a header with the server's square (select-coloured while in use), its host in mono
 * and the account's email, then its organizations as an inset group. An expired token is a row of
 * its own you can tap, not a banner to read. Tapping another organization switches to it without
 * a sign-in - the token is the user's on that server, not the organization's.
 */
const props = defineProps<{
  group: AccountGroup;
  organizationId: string | null;
  syncing: boolean;
}>();
const emit = defineEmits<{ choose: [organizationId: string]; menu: []; signInAgain: [] }>();
const { t } = useI18n();
</script>
