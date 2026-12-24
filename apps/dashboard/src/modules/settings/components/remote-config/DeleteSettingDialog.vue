<script setup lang="ts">
import { productionPhrase, settingEffects } from "@capuchoo/core";
import { computed, watch } from "vue";
import { toast } from "vue-sonner";
import ConfirmDialog from "@/shared/components/ConfirmDialog.vue";
import type { Channel } from "@/shared/types/release";
import type { RemoteSettingsApi } from "../../composables/useRemoteSettings";
import type { RemoteSetting } from "../../types/remote-settings.types";
import EffectList from "./EffectList.vue";

const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{
  setting: RemoteSetting;
  channels: readonly Channel[];
  remove: RemoteSettingsApi["remove"];
}>();
const emit = defineEmits<{ deleted: [] }>();

const effects = computed(() => settingEffects(props.channels, props.setting, null));
const phrase = computed(() => productionPhrase(effects.value));

watch(open, (value) => {
  if (value) props.remove.reset();
});

function confirm() {
  const { key, revision } = props.setting;
  props.remove.mutate(
    { key, revision, confirm: phrase.value },
    {
      onSuccess: () => {
        toast.success(`${key} deleted`);
        open.value = false;
        emit("deleted");
      },
    },
  );
}
</script>

<template>
  <ConfirmDialog
    v-model:open="open"
    :title="`Delete ${props.setting.key}`"
    description="Every value it has goes with it, and apps use the one built into them. The audit log keeps what it was."
    confirm-label="Delete setting"
    destructive
    :require-text="phrase"
    :pending="props.remove.isPending.value"
    :error="props.remove.error.value"
    @confirm="confirm"
  >
    <EffectList :effects="effects" />
  </ConfirmDialog>
</template>
