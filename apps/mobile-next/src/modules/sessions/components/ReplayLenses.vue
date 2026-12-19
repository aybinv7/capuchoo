<template>
  <StepRail
    ref="rail"
    :items="props.items"
    :current="props.current"
    :playing="props.playing"
    :empty="t(`replay.lens.empty.${lens}`)"
    @open="(item: ActivityItem) => emit('open', item)"
  >
    <template #header>
      <M3Tabs v-model="lens" variant="secondary" scrollable :label="t('replay.activity')">
        <M3Tab v-for="name in LENSES" :key="name" :value="name" :label="labelOf(name)" />
      </M3Tabs>
    </template>
  </StepRail>
</template>

<script setup lang="ts">
import { LENSES, type ActivityItem, type Lens } from "../composables/useSessionActivity";
import StepRail from "./StepRail.vue";

/**
 * The session beside its video, through one lens at a time: the story (what the person did and
 * what broke), every console line, every request, every database write. Each is the same dial,
 * kept on the playhead; switching lens lands on the playhead at once rather than gliding there.
 */
const props = defineProps<{
  items: readonly ActivityItem[];
  current: number;
  playing: boolean;
  counts: { console: number; network: number; data: number };
}>();
const lens = defineModel<Lens>("lens", { required: true });
const emit = defineEmits<{ open: [item: ActivityItem] }>();
const { t } = useI18n();

const rail = useTemplateRef<InstanceType<typeof StepRail>>("rail");

const capped = (count: number) => (count > 999 ? "999+" : String(count));

function labelOf(name: Lens): string {
  const label = t(`replay.lens.${name}`);
  return name === "story" || props.counts[name] === 0
    ? label
    : `${label} ${capped(props.counts[name])}`;
}

watch(lens, () => nextTick(() => rail.value?.recentre()));
</script>
