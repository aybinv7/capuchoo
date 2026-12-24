<script setup lang="ts">
import type { SettingValue } from "@capuchoo/core";
import { computed } from "vue";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import EnvBadge from "@/shared/components/EnvBadge.vue";
import RelativeTime from "@/shared/components/RelativeTime.vue";
import { orderChannels } from "@/shared/lib/channels";
import type { Channel } from "@/shared/types/release";
import type { RemoteSetting } from "../../types/remote-settings.types";
import SettingValueText from "./SettingValueText.vue";

const MOST_SHOWN = 3;

const props = defineProps<{
  settings: readonly RemoteSetting[];
  channels: readonly Channel[];
}>();
const emit = defineEmits<{ open: [key: string] }>();

const ordered = computed(() => orderChannels(props.channels).map(({ channel }) => channel));

const rows = computed(() =>
  props.settings.map((setting) => {
    const own = ordered.value.flatMap((channel) => {
      const value: SettingValue | undefined = setting.channels[channel.name];
      return value === undefined ? [] : [{ channel, value }];
    });
    return { setting, own: own.slice(0, MOST_SHOWN), more: Math.max(0, own.length - MOST_SHOWN) };
  }),
);
</script>

<template>
  <div class="overflow-hidden rounded-lg border">
    <Table>
      <TableHeader class="bg-surface">
        <TableRow>
          <TableHead>Setting</TableHead>
          <TableHead>Default</TableHead>
          <TableHead>Different on</TableHead>
          <TableHead class="hidden text-right md:table-cell">Changed</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow
          v-for="{ setting, own, more } in rows"
          :key="setting.key"
          class="cursor-pointer"
          @click="emit('open', setting.key)"
        >
          <TableCell class="py-3 whitespace-normal md:w-1/2 md:max-w-0">
            <div class="w-40 md:w-auto">
              <button
                type="button"
                class="focus-visible:ring-ring/50 block max-w-full rounded-sm text-left font-mono text-sm break-all outline-none focus-visible:ring-3 md:truncate"
                @click.stop="emit('open', setting.key)"
              >
                {{ setting.key }}
              </button>
              <p
                class="text-muted-foreground line-clamp-2 text-xs md:line-clamp-1"
                :title="setting.description"
              >
                {{ setting.description }}
              </p>
            </div>
          </TableCell>
          <TableCell class="max-w-40"><SettingValueText :value="setting.default" /></TableCell>
          <TableCell>
            <div class="flex flex-col gap-1">
              <span
                v-for="{ channel, value } in own"
                :key="channel.id"
                class="flex items-center gap-2"
              >
                <EnvBadge :environment="channel.environment" size="sm" />
                <span
                  v-if="channel.name !== channel.environment"
                  class="max-w-28 truncate font-mono text-xs"
                  >{{ channel.name }}</span
                >
                <SettingValueText :value="value" class="max-w-32" />
              </span>
              <span v-if="more > 0" class="text-muted-foreground text-xs">and {{ more }} more</span>
            </div>
          </TableCell>
          <TableCell class="text-muted-foreground hidden text-right text-xs md:table-cell">
            <RelativeTime :value="setting.updated_at" />
            <p class="ml-auto max-w-40 truncate" :title="setting.updated_by ?? undefined">
              {{ setting.updated_by }}
            </p>
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </div>
</template>
