<script setup lang="ts">
import type { SettingKind } from "@capuchoo/core";
import { Pencil, Trash2 } from "@lucide/vue";
import { computed, ref } from "vue";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import ConfirmDialog from "@/shared/components/ConfirmDialog.vue";
import EnvBadge from "@/shared/components/EnvBadge.vue";
import { useAppPermissions } from "@/shared/composables/useAppPermissions";
import type { Channel } from "@/shared/types/release";
import { useRemoteConfig } from "../../composables/useRemoteConfig";
import { kindOfEntry } from "../../lib/remote-config/from-untyped";
import type { ConfigEntry } from "../../types/settings.types";
import ConfigEntryDialog from "../ConfigEntryDialog.vue";
import SettingsSection from "../SettingsSection.vue";

const props = defineProps<{
  appId: string;
  entries: readonly ConfigEntry[];
  channels: readonly Channel[];
}>();
const emit = defineEmits<{ type: [entry: ConfigEntry, kind: SettingKind] }>();

const permissions = useAppPermissions();
const { save, remove } = useRemoteConfig(() => props.appId);

const gate = computed(() => permissions.administer.value);
const rows = computed(() => props.entries.map((entry) => ({ entry, kind: kindOfEntry(entry) })));

const editing = ref<ConfigEntry | null>(null);
const editOpen = ref(false);
const deleting = ref<ConfigEntry | null>(null);
const deleteOpen = ref(false);

function edit(entry: ConfigEntry) {
  editing.value = entry;
  editOpen.value = true;
}

function askDelete(entry: ConfigEntry) {
  deleting.value = entry;
  deleteOpen.value = true;
}

function confirmDelete() {
  if (!deleting.value) return;
  remove.mutate(deleting.value.id, { onSuccess: () => (deleteOpen.value = false) });
}
</script>

<template>
  <SettingsSection
    title="Older entries"
    description="Apps only get these with an update response, and nothing checks what they hold."
  >
    <div class="overflow-hidden rounded-lg border">
      <Table>
        <TableHeader class="bg-surface">
          <TableRow>
            <TableHead>Key</TableHead>
            <TableHead>Reaches</TableHead>
            <TableHead class="w-2/5">Value</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="{ entry, kind } in rows" :key="entry.id">
            <TableCell class="font-mono text-sm">{{ entry.key }}</TableCell>
            <TableCell>
              <div class="flex items-center gap-1.5">
                <EnvBadge
                  v-if="entry.environment !== 'all'"
                  :environment="entry.environment"
                  size="sm"
                />
                <span v-if="entry.channel" class="font-mono text-xs">{{ entry.channel }}</span>
                <span
                  v-if="entry.environment === 'all' && !entry.channel"
                  class="text-muted-foreground text-xs"
                  >every channel</span
                >
              </div>
            </TableCell>
            <TableCell class="max-w-0 truncate font-mono text-xs" :title="entry.value">{{
              entry.value
            }}</TableCell>
            <TableCell class="text-right">
              <div v-if="gate.ok" class="flex justify-end gap-1">
                <Button v-if="kind" variant="outline" size="sm" @click="emit('type', entry, kind)">
                  Give it a type
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  :aria-label="`Edit ${entry.key}`"
                  @click="edit(entry)"
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  :aria-label="`Delete ${entry.key}`"
                  @click="askDelete(entry)"
                >
                  <Trash2 />
                </Button>
              </div>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>

    <ConfigEntryDialog
      v-model:open="editOpen"
      :entry="editing"
      :channels="props.channels"
      :save="save"
    />
    <ConfirmDialog
      v-model:open="deleteOpen"
      :title="`Delete ${deleting?.key}`"
      description="Devices stop receiving this value, or fall back to a broader one, on their next check."
      confirm-label="Delete value"
      destructive
      :pending="remove.isPending.value"
      @confirm="confirmDelete"
    />
  </SettingsSection>
</template>
