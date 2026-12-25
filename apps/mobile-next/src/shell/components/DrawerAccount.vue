<template>
  <button
    v-if="props.current"
    v-ripple
    type="button"
    class="drawer-account m3-state bevel mx-3 flex items-center gap-3 rounded-2xl bg-surface-container-high p-3 text-start"
    :aria-label="t('drawer.account.switch')"
    @click="emit('switch')"
  >
    <MonogramTile
      :name="props.current.organization?.name ?? props.current.host"
      size="l"
      selected
    />
    <span class="min-w-0 flex-1">
      <span class="type-title-medium block truncate text-on-surface">
        {{ props.current.organization?.name ?? t("drawer.account.noOrganization") }}
      </span>
      <span class="mono type-label-small block truncate text-on-surface-variant" dir="ltr">
        {{ props.current.host }}
      </span>
    </span>
    <i-ms-key-off-outline-rounded
      v-if="props.current.account.needs_sign_in"
      class="size-5 text-warning"
      :aria-label="t('accounts.expired')"
    />
    <span class="flex size-8 items-center justify-center rounded-full bg-surface-container-highest">
      <i-ms-unfold-more-rounded class="size-5 text-on-surface-variant" />
    </span>
  </button>

  <button
    v-else
    v-ripple
    type="button"
    class="drawer-account m3-state bevel mx-3 flex items-center gap-3 rounded-2xl bg-surface-container-high p-3 text-start"
    @click="emit('add')"
  >
    <span
      class="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-select-container text-on-select-container"
    >
      <i-ms-add-link-rounded class="size-6" />
    </span>
    <span class="min-w-0 flex-1">
      <span class="type-title-medium block text-on-surface">{{ t("drawer.account.none") }}</span>
      <span class="type-body-small block text-on-surface-variant">{{
        t("drawer.account.hint")
      }}</span>
    </span>
    <i-ms-chevron-right-rounded class="size-6 text-on-surface-variant rtl:-scale-x-100" />
  </button>
</template>

<script setup lang="ts">
import { vRipple } from "@cavulsqa/m3e-vue";
import type { Organization } from "@/domains/accounts/accounts.repository";
import MonogramTile from "@/shared/components/identity/MonogramTile.vue";
import type { SwitcherAccount } from "../composables/useDrawerContext";

/**
 * The drawer's head: which organization on which server the app is looking at, one tap from the
 * switcher. With no server yet the whole card is the way in.
 */
const props = defineProps<{
  current: (SwitcherAccount & { organization: Organization | null }) | null;
}>();
const emit = defineEmits<{ add: []; switch: [] }>();
const { t } = useI18n();
</script>

<style scoped>
.drawer-account {
  border: 0;
  width: auto;
  font: inherit;
  cursor: pointer;
}
</style>
