<template>
  <M3BottomSheet
    :open="props.open"
    :title="t('switcher.title')"
    :label="t('switcher.title')"
    @update:open="emit('update:open', $event)"
  >
    <div class="flex flex-col gap-2 pb-2">
      <section v-for="entry in props.accounts" :key="entry.account.id">
        <p class="mono type-label-medium m-0 px-6 pt-3 pb-1 text-on-surface-variant" dir="ltr">
          {{ entry.host }} · {{ entry.account.email }}
        </p>
        <M3List variant="standard" :label="entry.host">
          <M3ListItem
            v-for="org in entry.organizations"
            :key="org.id"
            clickable
            :selected="isCurrent(entry.account.id, org.id)"
            :headline="org.name"
            @click="choose(entry.account.id, org.id)"
          >
            <template #leading>
              <M3Shape
                :shape="isCurrent(entry.account.id, org.id) ? 'cookie9Sided' : 'circle'"
                class="size-9"
                :class="
                  isCurrent(entry.account.id, org.id)
                    ? 'bg-select-container text-on-select-container'
                    : 'bg-surface-container-highest text-on-surface-variant'
                "
              >
                <span class="type-title-small" aria-hidden="true">{{ org.name.charAt(0) }}</span>
              </M3Shape>
            </template>
            <template v-if="isCurrent(entry.account.id, org.id)" #trailing>
              <i-ms-check-rounded class="text-primary" />
            </template>
          </M3ListItem>
          <M3ListItem
            v-if="entry.account.needs_sign_in"
            clickable
            tone="destructive"
            :headline="t('accounts.signInAgain')"
            :supporting="t('accounts.expired')"
            @click="emit('signInAgain', entry.account.endpoint, entry.account.email)"
          >
            <template #leading><i-ms-key-off-outline-rounded /></template>
          </M3ListItem>
        </M3List>
      </section>
    </div>

    <template #footer>
      <div class="flex gap-2 px-4 pb-4">
        <M3Button variant="tonal" size="s" class="flex-1" @click="emit('add')">
          <template #icon><i-ms-add-rounded /></template>
          {{ t("switcher.add") }}
        </M3Button>
        <M3Button variant="text" size="s" class="flex-1" @click="emit('manage')">
          {{ t("switcher.manage") }}
        </M3Button>
      </div>
    </template>
  </M3BottomSheet>
</template>

<script setup lang="ts">
import type { SwitcherAccount } from "../composables/useDrawerContext";

/**
 * Every organization on every server, one tap each. Switching never signs out: an organization is
 * a filter over what the server already sent, a server is a different token from the vault.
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

function isCurrent(accountId: string, organizationId: string): boolean {
  return props.accountId === accountId && props.organizationId === organizationId;
}

function choose(accountId: string, organizationId: string) {
  emit("choose", accountId, organizationId);
}
</script>
