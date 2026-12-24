<script setup lang="ts">
import type { SettingKind } from "@capuchoo/core";
import { Plus, SlidersHorizontal } from "@lucide/vue";
import { computed, ref } from "vue";
import { Skeleton } from "@/components/ui/skeleton";
import EmptyState from "@/shared/components/EmptyState.vue";
import ErrorNotice from "@/shared/components/ErrorNotice.vue";
import GateButton from "@/shared/components/GateButton.vue";
import { useAppPermissions } from "@/shared/composables/useAppPermissions";
import { useCurrentApp } from "@/shared/composables/useCurrentApp";
import { useQueryParam } from "@/shared/composables/useQueryParam";
import { useCatalog } from "@/shared/queries/useCatalog";
import SettingsSection from "../components/SettingsSection.vue";
import CreateSettingDialog from "../components/remote-config/CreateSettingDialog.vue";
import EditSettingDialog from "../components/remote-config/EditSettingDialog.vue";
import SettingSheet from "../components/remote-config/SettingSheet.vue";
import SettingsTable from "../components/remote-config/SettingsTable.vue";
import UntypedEntries from "../components/remote-config/UntypedEntries.vue";
import { useRemoteSettings } from "../composables/useRemoteSettings";
import type { ConfigEntry } from "../types/settings.types";

const { appId } = useCurrentApp();
const permissions = useAppPermissions();
const { channels } = useCatalog(appId);
const api = useRemoteSettings(appId);
const { list, settings, untyped } = api;

const openKey = useQueryParam<string>("setting", "");
const shown = computed(() => settings.value.find(({ key }) => key === openKey.value) ?? null);
const taken = computed(() => settings.value.map(({ key }) => key));

const creating = ref(false);
const typing = ref<{ entry: ConfigEntry; kind: SettingKind } | null>(null);
const editing = ref(false);

function add(from: typeof typing.value) {
  typing.value = from;
  creating.value = true;
}
</script>

<template>
  <SettingsSection
    title="Remote config"
    description="What the app reads from here while it runs, without a release."
  >
    <template #actions>
      <GateButton size="sm" :gate="permissions.administer.value" @click="add(null)">
        <Plus />
        Add setting
      </GateButton>
    </template>

    <ErrorNotice v-if="list.error.value" :error="list.error.value" :retry="() => list.refetch()" />
    <Skeleton v-else-if="list.isPending.value" class="h-32 w-full" />
    <EmptyState
      v-else-if="settings.length === 0"
      :icon="SlidersHorizontal"
      title="No settings yet"
      description="Add one for each thing you want to change without a release."
    />
    <SettingsTable v-else :settings="settings" :channels="channels" @open="openKey = $event" />
  </SettingsSection>

  <UntypedEntries
    v-if="untyped.length > 0"
    :app-id="appId"
    :entries="untyped"
    :channels="channels"
    @type="(entry, kind) => add({ entry, kind })"
  />

  <CreateSettingDialog
    v-model:open="creating"
    :from="typing"
    :channels="channels"
    :taken="taken"
    :create="api.create"
    @created="openKey = $event"
  />
  <template v-if="shown">
    <SettingSheet
      :key="shown.key"
      :open="true"
      :app-id="appId"
      :setting="shown"
      :channels="channels"
      :api="api"
      @update:open="openKey = ''"
      @edit="editing = true"
    />
    <EditSettingDialog v-model:open="editing" :setting="shown" :edit="api.edit" />
  </template>
</template>
