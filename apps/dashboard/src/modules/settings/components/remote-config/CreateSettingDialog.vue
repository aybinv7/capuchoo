<script setup lang="ts">
import { productionPhrase, settingEffects, type SettingKind } from "@capuchoo/core";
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
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { isApiError } from "@/shared/api/errors";
import ConfirmPhrase from "@/shared/components/ConfirmPhrase.vue";
import ErrorNotice from "@/shared/components/ErrorNotice.vue";
import type { Channel } from "@/shared/types/release";
import type { RemoteSettingsApi } from "../../composables/useRemoteSettings";
import {
  definitionOfEntry,
  keyProblem,
  newDefinition,
  shapeOf,
  shapeProblem,
} from "../../lib/remote-config/definition-draft";
import { readDraft } from "../../lib/remote-config/value-draft";
import type { ConfigEntry } from "../../types/settings.types";
import DefinitionFields from "./DefinitionFields.vue";
import ValueEditor from "./ValueEditor.vue";

const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{
  /** The older entry being given a type; its key is kept, and so is what every channel gets. */
  from: { entry: ConfigEntry; kind: SettingKind } | null;
  channels: readonly Channel[];
  taken: readonly string[];
  create: RemoteSettingsApi["create"];
}>();
const emit = defineEmits<{ created: [key: string] }>();

const draft = ref(newDefinition());
const typed = ref("");

watch(open, (value) => {
  if (!value) return;
  props.create.reset();
  typed.value = "";
  draft.value = props.from ? definitionOfEntry(props.from.entry, props.from.kind) : newDefinition();
});

const shape = computed(() => shapeOf(draft.value));
const value = computed(() => readDraft(shape.value, draft.value.value));
const badValue = computed(() => (draft.value.value === "" ? null : value.value.problem));

const phrase = computed(() => {
  const { error } = props.create;
  if (isApiError(error.value) && typeof error.value.details.confirm === "string")
    return error.value.details.confirm;
  if (props.from !== null) return null;
  return productionPhrase(
    settingEffects(props.channels, null, { default: value.value.value ?? "", channels: {} }),
  );
});

const ready = computed(
  () =>
    draft.value.key !== "" &&
    keyProblem(draft.value.key, props.taken) === null &&
    shapeProblem(draft.value) === null &&
    value.value.value !== null &&
    (phrase.value === null || typed.value.trim() === phrase.value) &&
    !props.create.isPending.value,
);

function submit() {
  if (!ready.value || value.value.value === null) return;
  const { key, description } = draft.value;
  props.create.mutate(
    { ...shape.value, key, description, value: value.value.value, confirm: phrase.value },
    {
      onSuccess: () => {
        toast.success(`${key} added`);
        open.value = false;
        emit("created", key);
      },
    },
  );
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{{
          props.from ? `Give ${props.from.entry.key} a type` : "New setting"
        }}</DialogTitle>
        <DialogDescription>{{
          props.from
            ? "A channel that gets a value today keeps it. The others get the default."
            : "It does something once the app's code reads its key."
        }}</DialogDescription>
      </DialogHeader>
      <form id="create-setting" novalidate @submit.prevent="submit">
        <FieldGroup class="gap-4">
          <DefinitionFields
            v-model="draft"
            :fixed="false"
            :key-fixed="props.from !== null"
            :taken="props.taken"
          />
          <Field :data-invalid="badValue ? true : undefined">
            <FieldLabel for="new-setting-value">Default</FieldLabel>
            <ValueEditor
              id="new-setting-value"
              v-model="draft.value"
              :shape="shape"
              :invalid="Boolean(badValue)"
            />
            <FieldError v-if="badValue">{{ badValue }}</FieldError>
          </Field>
          <ConfirmPhrase v-if="phrase" v-model="typed" :phrase="phrase" />
          <ErrorNotice v-if="props.create.error.value" :error="props.create.error.value" />
        </FieldGroup>
      </form>
      <DialogFooter>
        <Button variant="outline" @click="open = false">Cancel</Button>
        <Button type="submit" form="create-setting" :disabled="!ready">
          <Spinner v-if="props.create.isPending.value" />
          Add setting
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
