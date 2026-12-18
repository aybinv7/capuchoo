<template>
  <button
    v-if="props.current"
    v-ripple
    type="button"
    class="drawer-account bevel mx-3 flex items-center gap-3 rounded-xl bg-surface-container-high p-3 text-start"
    :aria-label="t('drawer.account.switch')"
    @click="emit('switch')"
  >
    <M3Shape
      shape="cookie9Sided"
      class="size-11 shrink-0 bg-select-container text-on-select-container"
    >
      <span class="type-title-medium" aria-hidden="true">{{ initial }}</span>
    </M3Shape>
    <span class="min-w-0 flex-1">
      <span class="type-title-small block truncate text-on-surface">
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
    <i-ms-unfold-more-rounded class="size-6 text-on-surface-variant" />
  </button>

  <section
    v-else
    class="bevel mx-3 flex items-center gap-3 rounded-xl bg-surface-container-high p-3"
  >
    <M3Shape
      shape="cookie6Sided"
      class="size-11 shrink-0 bg-select-container text-on-select-container"
    >
      <i-ms-dns-outline-rounded class="size-6" />
    </M3Shape>
    <div class="min-w-0 flex-1">
      <p class="type-title-small m-0 truncate text-on-surface">{{ t("drawer.account.none") }}</p>
      <p class="type-body-small m-0 truncate text-on-surface-variant">
        {{ t("drawer.account.hint") }}
      </p>
    </div>
    <M3IconButton variant="tonal" :label="t('drawer.account.add')" @click="emit('add')">
      <i-ms-add-rounded />
    </M3IconButton>
  </section>
</template>

<script setup lang="ts">
import { vRipple } from "@cavulsqa/m3e-vue";
import type { Organization } from "@/domains/accounts/accounts.repository";
import type { SwitcherAccount } from "../composables/useDrawerContext";

/**
 * The drawer's head: which organization on which server the app is looking at, one tap from the
 * switcher. With no account yet it is the way in.
 */
const props = defineProps<{
  current: (SwitcherAccount & { organization: Organization | null }) | null;
}>();
const emit = defineEmits<{ add: []; switch: [] }>();
const { t } = useI18n();

const initial = computed(() =>
  (props.current?.organization?.name ?? props.current?.host ?? "?").charAt(0).toUpperCase(),
);
</script>

<style scoped>
.drawer-account {
  border: 0;
  width: auto;
  font: inherit;
  cursor: pointer;
}
</style>
