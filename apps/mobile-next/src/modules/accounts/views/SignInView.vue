<template>
  <AppPage :title="title" name="accounts-sign-in" back>
    <form class="flex flex-col gap-4 px-4 pt-2 pb-8" novalidate @submit.prevent="onSubmit">
      <header class="flex items-center gap-4 px-2 pb-2">
        <M3Shape
          shape="cookie9Sided"
          class="size-16 shrink-0 bg-select-container text-on-select-container"
        >
          <i-ms-dns-outline-rounded class="size-8" />
        </M3Shape>
        <p class="type-body-medium m-0 text-on-surface-variant">{{ t("signIn.lead") }}</p>
      </header>

      <div v-if="form.knownServers.value.length > 0" class="flex flex-wrap gap-2 px-1">
        <M3Chip
          v-for="server in form.knownServers.value"
          :key="server"
          kind="suggestion"
          :label="hostOf(server)"
          @click="form.endpoint.value = server"
        />
      </div>

      <M3TextField
        v-model="form.endpoint.value"
        variant="outlined"
        :label="t('signIn.server')"
        :supporting="form.endpointError.value ? undefined : t('signIn.serverHint')"
        :error="form.endpointError.value"
        type="url"
        inputmode="url"
        autocomplete="url"
        autocapitalize="off"
        spellcheck="false"
        enterkeyhint="next"
        value-dir="ltr"
        @blur="form.touch"
      >
        <template #leading><i-ms-dns-outline-rounded /></template>
      </M3TextField>

      <M3TextField
        v-model="form.email.value"
        variant="outlined"
        :label="t('signIn.email')"
        type="email"
        inputmode="email"
        autocomplete="username"
        autocapitalize="off"
        spellcheck="false"
        enterkeyhint="next"
        value-dir="ltr"
      >
        <template #leading><i-ms-mail-outline-rounded /></template>
      </M3TextField>

      <M3TextField
        v-model="form.password.value"
        variant="outlined"
        :label="t('signIn.password')"
        :type="reveal ? 'text' : 'password'"
        autocomplete="current-password"
        enterkeyhint="go"
      >
        <template #leading><i-ms-lock-outline-rounded /></template>
        <template #trailing>
          <M3IconButton
            :label="reveal ? t('signIn.hidePassword') : t('signIn.showPassword')"
            @click="reveal = !reveal"
          >
            <i-ms-visibility-off-outline-rounded v-if="reveal" />
            <i-ms-visibility-outline-rounded v-else />
          </M3IconButton>
        </template>
      </M3TextField>

      <Transition name="sign-in-error">
        <p
          v-if="form.error.value"
          role="alert"
          class="type-body-medium m-0 flex items-start gap-3 rounded-lg bg-error-container px-4 py-3 text-on-error-container"
        >
          <i-ms-error-outline-rounded class="size-5 shrink-0" />
          <span>{{ form.error.value }}</span>
        </p>
      </Transition>

      <M3Button
        type="submit"
        variant="filled"
        size="m"
        class="mt-2 w-full"
        :disabled="!form.canSubmit.value"
      >
        <M3LoadingIndicator v-if="form.busy.value" :label="t('signIn.signingIn')" class="size-6" />
        <span v-else>{{ t("signIn.submit") }}</span>
      </M3Button>
      <p class="type-body-small m-0 px-2 text-center text-on-surface-variant">
        {{ t("signIn.footnote") }}
      </p>
    </form>
  </AppPage>
</template>

<script setup lang="ts">
import type { Router } from "framework7/types";
import { endpointHost } from "@/shared/api/endpoint";
import { useSignIn } from "../composables/useSignIn";

const props = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();

const { t } = useI18n();
const drawer = useDrawer();
const query = props.f7route.query as { endpoint?: string; email?: string };
const form = useSignIn({ endpoint: query.endpoint, email: query.email });
const reveal = ref(false);
const title = computed(() => (query.email ? t("signIn.again") : t("signIn.title")));

function hostOf(endpoint: string): string {
  return endpointHost(endpoint);
}

async function onSubmit() {
  if (!(await form.submit())) return;
  props.f7router.back();
  drawer.show();
}
</script>

<style scoped>
.sign-in-error-enter-active,
.sign-in-error-leave-active {
  transition:
    opacity var(--md-sys-motion-spring-fast-effects-duration)
      var(--md-sys-motion-spring-fast-effects),
    transform var(--md-sys-motion-spring-fast-spatial-duration)
      var(--md-sys-motion-spring-fast-spatial);
}
.sign-in-error-enter-from,
.sign-in-error-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
