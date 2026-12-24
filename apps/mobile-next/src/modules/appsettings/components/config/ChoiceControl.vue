<template>
  <M3List variant="segmented" :label="props.label">
    <M3ListItem
      v-for="choice in props.choices"
      :key="choice"
      clickable
      :selected="choice === picked"
      @click="picked = choice"
    >
      <template #leading>
        <i-ms-radio-button-checked-rounded v-if="choice === picked" />
        <i-ms-radio-button-unchecked-rounded v-else />
      </template>
      <span class="mono break-words" dir="auto">{{ choice }}</span>
    </M3ListItem>
  </M3List>
</template>

<script setup lang="ts">
/** One of a list, every choice in view: twenty at most, so nothing has to be opened to be read. */
const props = defineProps<{ choices: readonly string[]; label: string }>();
const picked = defineModel<string>({ required: true });
</script>
