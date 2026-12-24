<script setup lang="ts">
import { servedSetting } from "@capuchoo/core";
import { Pencil, Trash2 } from "@lucide/vue";
import { computed, ref } from "vue";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import CopyButton from "@/shared/components/CopyButton.vue";
import GateButton from "@/shared/components/GateButton.vue";
import { useAppPermissions } from "@/shared/composables/useAppPermissions";
import { orderChannels } from "@/shared/lib/channels";
import type { Channel } from "@/shared/types/release";
import type { RemoteSettingsApi } from "../../composables/useRemoteSettings";
import { shapeWords } from "../../lib/remote-config/setting-words";
import type { RemoteSetting } from "../../types/remote-settings.types";
import ChangeValueDialog from "./ChangeValueDialog.vue";
import ChannelValueRow from "./ChannelValueRow.vue";
import DeleteSettingDialog from "./DeleteSettingDialog.vue";
import SettingHistory from "./SettingHistory.vue";

const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{
  appId: string;
  setting: RemoteSetting;
  channels: readonly Channel[];
  api: RemoteSettingsApi;
}>();
const emit = defineEmits<{ edit: [] }>();

const permissions = useAppPermissions();
const changing = ref(false);
const deleting = ref(false);
const target = ref<{ channel: string | null; clearing: boolean }>({
  channel: null,
  clearing: false,
});

const isOwn = (channel: string) => props.setting.channels[channel] !== undefined;

const rows = computed(() =>
  orderChannels(props.channels).map(({ channel, depth }) => ({
    id: channel.id,
    name: channel.name,
    environment: channel.environment,
    nested: depth === 1,
    own: isOwn(channel.name),
    value: servedSetting(props.setting, channel.name),
    gate: permissions.deliver(channel.environment),
  })),
);
const defaultGate = computed(() => {
  const reachesProduction = rows.value.some((row) => row.environment === "prod" && !row.own);
  return permissions.deliver(reachesProduction ? "prod" : "dev");
});

function change(channel: string | null, clearing = false) {
  target.value = { channel, clearing };
  changing.value = true;
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent class="w-full gap-0 overflow-y-auto sm:max-w-lg">
      <SheetHeader class="border-b pr-12">
        <SheetTitle class="flex min-w-0 items-center gap-1.5">
          <span class="truncate font-mono">{{ props.setting.key }}</span>
          <CopyButton :value="props.setting.key" label="key" />
        </SheetTitle>
        <SheetDescription class="space-y-1 text-pretty">
          <span v-if="props.setting.description" class="text-foreground block">{{
            props.setting.description
          }}</span>
          <span class="block">{{ shapeWords(props.setting) }}</span>
        </SheetDescription>
      </SheetHeader>

      <div class="space-y-6 p-4">
        <ul class="divide-y rounded-lg border">
          <ChannelValueRow
            name="Default"
            :environment="null"
            :value="props.setting.default"
            own
            :gate="defaultGate"
            @change="change(null)"
          />
          <ChannelValueRow
            v-for="row in rows"
            :key="row.id"
            :name="row.name"
            :environment="row.environment"
            :value="row.value"
            :own="row.own"
            :nested="row.nested"
            :gate="row.gate"
            @change="change(row.name)"
            @clear="change(row.name, true)"
          />
        </ul>

        <section class="space-y-3">
          <h3 class="text-sm font-semibold">Changes</h3>
          <SettingHistory :app-id="props.appId" :setting-key="props.setting.key" />
        </section>
      </div>

      <footer class="mt-auto flex justify-between gap-2 border-t p-4">
        <GateButton
          variant="ghost"
          size="sm"
          :gate="permissions.administer.value"
          @click="deleting = true"
        >
          <Trash2 />
          Delete
        </GateButton>
        <GateButton
          variant="outline"
          size="sm"
          :gate="permissions.administer.value"
          @click="emit('edit')"
        >
          <Pencil />
          Edit
        </GateButton>
      </footer>

      <ChangeValueDialog
        v-model:open="changing"
        :setting="props.setting"
        :channel="target.channel"
        :clearing="target.clearing"
        :channels="props.channels"
        :change="props.api.changeValue"
      />
      <DeleteSettingDialog
        v-model:open="deleting"
        :setting="props.setting"
        :channels="props.channels"
        :remove="props.api.remove"
        @deleted="open = false"
      />
    </SheetContent>
  </Sheet>
</template>
