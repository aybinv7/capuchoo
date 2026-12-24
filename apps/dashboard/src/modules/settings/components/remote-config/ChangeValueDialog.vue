<script setup lang="ts">
import { productionPhrase, settingEffects, type SettingValues } from "@capuchoo/core";
import { computed, ref, watch } from "vue";
import { toast } from "vue-sonner";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import ConfirmDialog from "@/shared/components/ConfirmDialog.vue";
import type { Channel } from "@/shared/types/release";
import type { RemoteSettingsApi } from "../../composables/useRemoteSettings";
import { shapeWords } from "../../lib/remote-config/setting-words";
import { draftOf, readDraft } from "../../lib/remote-config/value-draft";
import type { RemoteSetting } from "../../types/remote-settings.types";
import EffectList from "./EffectList.vue";
import ValueEditor from "./ValueEditor.vue";

const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{
  setting: RemoteSetting;
  /** Null changes the default. */
  channel: string | null;
  /** The channel goes back to the default instead of getting a value. */
  clearing: boolean;
  channels: readonly Channel[];
  change: RemoteSettingsApi["changeValue"];
}>();

const draft = ref("");

const before = computed<SettingValues>(() => ({
  default: props.setting.default,
  channels: props.setting.channels,
}));

watch(
  open,
  (value) => {
    if (!value) return;
    props.change.reset();
    const own = props.channel === null ? undefined : props.setting.channels[props.channel];
    draft.value = draftOf(own ?? props.setting.default);
  },
  { immediate: true },
);

const read = computed(() => readDraft(props.setting, draft.value));

const after = computed<SettingValues | null>(() => {
  const { channel, clearing } = props;
  if (clearing && channel !== null) {
    const { [channel]: _own, ...others } = before.value.channels;
    return { default: before.value.default, channels: others };
  }
  const { value } = read.value;
  if (value === null) return null;
  return channel === null
    ? { ...before.value, default: value }
    : { ...before.value, channels: { ...before.value.channels, [channel]: value } };
});

const effects = computed(() =>
  after.value ? settingEffects(props.channels, before.value, after.value) : [],
);
const kept = computed(() => (props.channel === null ? Object.keys(props.setting.channels) : []));
const phrase = computed(() => productionPhrase(effects.value));
const same = computed(() => {
  if (props.clearing) return false;
  const held =
    props.channel === null ? props.setting.default : props.setting.channels[props.channel];
  return read.value.value === held;
});

const title = computed(() => {
  if (props.channel === null) return `Default of ${props.setting.key}`;
  return props.clearing
    ? `${props.channel} goes back to the default`
    : `${props.setting.key} on ${props.channel}`;
});

function confirm() {
  props.change.mutate(
    {
      key: props.setting.key,
      revision: props.setting.revision,
      channel: props.channel,
      value: props.clearing ? null : read.value.value,
      confirm: phrase.value,
    },
    {
      onSuccess: () => {
        toast.success(`${props.setting.key} changed`, {
          description: "Apps take it the next time they ask.",
        });
        open.value = false;
      },
    },
  );
}
</script>

<template>
  <ConfirmDialog
    v-model:open="open"
    :title="title"
    :description="props.setting.description || undefined"
    :confirm-label="phrase ? 'Change production' : 'Change'"
    :require-text="phrase"
    :pending="props.change.isPending.value"
    :error="props.change.error.value"
    :disabled="after === null || same"
    @confirm="confirm"
  >
    <Field v-if="!props.clearing" :data-invalid="read.problem ? true : undefined">
      <FieldLabel for="setting-value">{{ shapeWords(props.setting) }}</FieldLabel>
      <ValueEditor
        id="setting-value"
        v-model="draft"
        :shape="props.setting"
        :invalid="Boolean(read.problem)"
      />
      <FieldError v-if="read.problem">{{ read.problem }}</FieldError>
    </Field>
    <EffectList v-if="after" :effects="effects" :kept="kept" />
  </ConfirmDialog>
</template>
