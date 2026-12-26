<script setup lang="ts">
import { ChevronsUp } from "@lucide/vue";
import { computed } from "vue";
import { DropdownMenuItem, DropdownMenuLabel } from "@/components/ui/dropdown-menu";
import { useAppPermissions } from "@/shared/composables/useAppPermissions";
import { promotionRoute } from "@/shared/delivery/lib/promotion";
import type { Artefact, Channel, ReleaseCatalog } from "@/shared/types/release";

const props = defineProps<{ artefact: Artefact; catalog: ReleaseCatalog }>();
const emit = defineEmits<{ promote: [source: Channel, target: Channel] }>();

const permissions = useAppPermissions();
const route = computed(() => promotionRoute(props.artefact, props.catalog.channels));
const separate = computed(() => props.catalog.shared_builds_from === null);
</script>

<template>
  <template v-if="route">
    <DropdownMenuItem
      v-for="target in route.targets"
      :key="target.id"
      :disabled="separate || !permissions.deliver(target.environment).ok"
      @select="emit('promote', route.source, target)"
    >
      <ChevronsUp class="size-4" />
      <span class="truncate">Promote to {{ target.name }}</span>
    </DropdownMenuItem>
    <DropdownMenuLabel
      v-if="separate"
      class="text-muted-foreground pt-0 pl-8 text-xs font-normal text-pretty"
    >
      This app builds per channel. An admin can change that in Settings, General.
    </DropdownMenuLabel>
  </template>
</template>
