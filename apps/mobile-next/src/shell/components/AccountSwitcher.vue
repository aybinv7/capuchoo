<template>
  <M3BottomSheet
    :open="props.open"
    :title="t('switcher.title')"
    :label="t('switcher.title')"
    @update:open="emit('update:open', $event)"
  >
    <div class="flex flex-col gap-4 pb-2">
      <section
        v-for="entry in props.accounts"
        :key="entry.account.id"
        class="flex flex-col gap-1"
        :aria-label="entry.host"
      >
        <header class="flex min-h-10 items-center gap-2 px-6">
          <span
            class="size-2 shrink-0 rounded-full"
            :class="entry.account.needs_sign_in ? 'bg-warning' : 'bg-success'"
            aria-hidden="true"
          />
          <span class="flex min-w-0 flex-1 items-baseline gap-2">
            <span class="mono type-label-large truncate text-on-surface" dir="ltr">{{
              entry.host
            }}</span>
            <span
              v-if="sharedHosts.has(entry.host)"
              class="type-label-small truncate text-on-surface-variant"
              dir="ltr"
            >
              {{ entry.account.email }}
            </span>
          </span>
          <M3Button
            v-if="entry.account.needs_sign_in"
            variant="tonal"
            size="xs"
            @click="emit('signInAgain', entry.account.endpoint, entry.account.email)"
          >
            {{ t("accounts.signInAgain") }}
          </M3Button>
        </header>
        <OrganizationList
          :organizations="entry.organizations"
          :current-id="entry.account.id === props.accountId ? props.organizationId : null"
          :label="entry.host"
          @choose="emit('choose', entry.account.id, $event)"
        />
      </section>
    </div>

    <template #footer>
      <div class="flex gap-2 px-4 pb-4">
        <M3Button variant="tonal" size="m" class="flex-1" @click="emit('add')">
          <template #icon><i-ms-add-link-rounded /></template>
          {{ t("switcher.add") }}
        </M3Button>
        <M3Button variant="text" size="m" @click="emit('manage')">
          {{ t("switcher.manage") }}
        </M3Button>
      </div>
    </template>
  </M3BottomSheet>
</template>

<script setup lang="ts">
import OrganizationList from "@/shared/components/identity/OrganizationList.vue";
import type { SwitcherAccount } from "../composables/useDrawerContext";

/**
 * Every organization on every server, one tap each. A server is a quiet mono label with a status
 * dot - green while its token works, amber once it needs a sign-in - over an inset group of its
 * organizations, so the eye lands on names, not on chrome. The account's email shows only where
 * two accounts share a server. Switching never signs out.
 */
const props = defineProps<{
  open: boolean;
  accounts: SwitcherAccount[];
  accountId: string | null;
  organizationId: string | null;
}>();
const emit = defineEmits<{
  "update:open": [open: boolean];
  choose: [accountId: string, organizationId: string];
  signInAgain: [endpoint: string, email: string];
  add: [];
  manage: [];
}>();
const { t } = useI18n();

const sharedHosts = computed(() => {
  const seen = new Set<string>();
  const shared = new Set<string>();
  for (const entry of props.accounts) {
    if (seen.has(entry.host)) shared.add(entry.host);
    seen.add(entry.host);
  }
  return shared;
});
</script>
