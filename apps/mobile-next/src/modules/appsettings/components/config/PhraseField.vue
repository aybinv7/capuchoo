<template>
  <M3TextField
    v-model="typed"
    variant="outlined"
    :label="t('config.phrase.label', { phrase: props.phrase })"
    :supporting="t('config.phrase.about')"
    :disabled="props.disabled"
    autocomplete="off"
    autocapitalize="off"
    spellcheck="false"
    enterkeyhint="done"
    value-dir="ltr"
  />
</template>

<script setup lang="ts">
/** The words a person types before production is served something else; the server checks them. */
const props = defineProps<{ phrase: string; disabled?: boolean }>();
const typed = defineModel<string>({ required: true });
const { t } = useI18n();
</script>
