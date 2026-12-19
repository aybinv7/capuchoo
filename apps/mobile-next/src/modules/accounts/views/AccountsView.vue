<template>
  <AppPage :title="t('accounts.title')" name="accounts" back>
    <div v-if="accounts.groups.value.length > 0" class="flex flex-col gap-7 pt-1 pb-28">
      <p class="mono type-label-medium m-0 px-6 text-on-surface-variant">
        {{
          t("accounts.summary", {
            servers: accounts.groups.value.length,
            organizations: organizationCount,
          })
        }}
      </p>
      <AccountCard
        v-for="group in accounts.groups.value"
        :key="group.account.id"
        :group="group"
        :organization-id="session.organizationId.value"
        :syncing="accounts.syncing.value === group.account.id"
        @choose="(org) => accounts.choose(group.account.id, org)"
        @menu="openMenu(group)"
        @sign-in-again="signInAgain(group)"
      />
    </div>
    <EmptyState
      v-else-if="!accounts.loading.value"
      shape="cookie6Sided"
      :headline="t('accounts.empty.headline')"
      :text="t('accounts.empty.text')"
    >
      <template #icon><i-ms-dns-outline-rounded class="size-10" /></template>
    </EmptyState>

    <template #fab="{ extended }">
      <M3Fab :label="t('accounts.add')" :extended="extended" @click="addServer">
        <i-ms-add-rounded />
      </M3Fab>
    </template>
  </AppPage>
</template>

<script setup lang="ts">
import type { Router } from "framework7/types";
import { markRaw } from "vue";
import LogoutIcon from "~icons/material-symbols/logout-rounded";
import KeyIcon from "~icons/material-symbols/key-outline-rounded";
import SyncIcon from "~icons/material-symbols/sync-rounded";
import { useSession } from "@/shared/session/useSession";
import AccountCard from "../components/AccountCard.vue";
import { useAccounts, type AccountGroup } from "../composables/useAccounts";

const props = defineProps<{ f7router: Router.Router }>();

const { t } = useI18n();
const session = useSession();
const accounts = useAccounts();
const sheet = useActionSheet();
const organizationCount = computed(() =>
  accounts.groups.value.reduce((total, group) => total + group.organizations.length, 0),
);
const icons = { logout: markRaw(LogoutIcon), key: markRaw(KeyIcon), sync: markRaw(SyncIcon) };

function addServer() {
  props.f7router.navigate("/accounts/sign-in/");
}

function signInAgain(group: AccountGroup) {
  const query = new URLSearchParams({
    endpoint: group.account.endpoint,
    email: group.account.email,
  });
  props.f7router.navigate(`/accounts/sign-in/?${query.toString()}`);
}

async function openMenu(group: AccountGroup) {
  const choice = await sheet.open({
    title: group.host,
    supporting: group.account.email,
    groups: [
      {
        items: [
          { id: "refresh", label: t("accounts.refresh"), icon: icons.sync },
          { id: "again", label: t("accounts.signInAgain"), icon: icons.key },
          {
            id: "signOut",
            label: t("accounts.signOut.confirm"),
            icon: icons.logout,
            tone: "destructive",
          },
        ],
      },
    ],
  });
  if (choice === "refresh") await accounts.refresh(group.account.id);
  else if (choice === "again") signInAgain(group);
  else if (choice === "signOut") await accounts.signOut(group);
}
</script>
