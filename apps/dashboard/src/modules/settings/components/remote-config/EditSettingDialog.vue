<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { toast } from "vue-sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import ErrorNotice from "@/shared/components/ErrorNotice.vue";
import type { RemoteSettingsApi } from "../../composables/useRemoteSettings";
import {
  definitionOf,
  newDefinition,
  shapeOf,
  shapeProblem,
} from "../../lib/remote-config/definition-draft";
import type { RemoteSetting } from "../../types/remote-settings.types";
import DefinitionFields from "./DefinitionFields.vue";

const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{ setting: RemoteSetting; edit: RemoteSettingsApi["edit"] }>();

const draft = ref(newDefinition());

watch(open, (value) => {
  if (!value) return;
  props.edit.reset();
  draft.value = definitionOf(props.setting);
});

const ready = computed(() => shapeProblem(draft.value) === null && !props.edit.isPending.value);

function submit() {
  if (!ready.value) return;
  const { kind, minimum, maximum, choices } = shapeOf(draft.value);
  props.edit.mutate(
    {
      key: props.setting.key,
      revision: props.setting.revision,
      description: draft.value.description,
      ...(kind === "integer" ? { minimum, maximum } : {}),
      ...(kind === "choice" ? { choices } : {}),
    },
    {
      onSuccess: () => {
        toast.success(`${props.setting.key} saved`);
        open.value = false;
      },
    },
  );
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Edit {{ props.setting.key }}</DialogTitle>
        <DialogDescription>
          The key and the kind stay, because installed apps read them. No channel's value changes.
        </DialogDescription>
      </DialogHeader>
      <form id="edit-setting" novalidate @submit.prevent="submit">
        <FieldGroup class="gap-4">
          <DefinitionFields v-model="draft" fixed key-fixed :taken="[]" />
          <ErrorNotice v-if="props.edit.error.value" :error="props.edit.error.value" />
        </FieldGroup>
      </form>
      <DialogFooter>
        <Button variant="outline" @click="open = false">Cancel</Button>
        <Button type="submit" form="edit-setting" :disabled="!ready">
          <Spinner v-if="props.edit.isPending.value" />
          Save
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
