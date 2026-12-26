<script setup lang="ts">
import { ArrowRight, CircleSlash } from "@lucide/vue";
import { computed } from "vue";
import { Checkbox } from "@/components/ui/checkbox";
import VersionTag from "../../components/VersionTag.vue";
import type { Artefact } from "../../types/release";
import type { PointerPreview } from "../lib/eligibility";

const picked = defineModel<boolean>("picked", { required: true });

const props = defineProps<{
  artefact: Artefact;
  /** What the target serves now. */
  from: Artefact | null;
  preview: PointerPreview | null;
}>();

const id = computed(() => `promote-${props.artefact.kind}`);
const refusal = computed(() => {
  const verdict = props.preview?.verdict;
  return verdict && !verdict.ok ? verdict.message : null;
});
const code = (artefact: Artefact | null) =>
  artefact?.kind === "native" ? artefact.version_code : null;
</script>

<template>
  <label :for="id" class="flex cursor-pointer items-start gap-3 px-4 py-3 text-sm">
    <Checkbox :id="id" v-model="picked" class="mt-0.5" />
    <span class="min-w-0 flex-1 space-y-1">
      <span class="flex flex-wrap items-center gap-2">
        <span class="w-24 font-medium">
          {{ props.artefact.kind === "ota" ? "OTA bundle" : "Native build" }}
        </span>
        <VersionTag
          :kind="props.artefact.kind"
          :version="props.from?.version_name"
          :code="code(props.from)"
          muted
        />
        <ArrowRight class="text-muted-foreground size-3.5" />
        <VersionTag
          :kind="props.artefact.kind"
          :version="props.artefact.version_name"
          :code="code(props.artefact)"
          class="font-semibold"
        />
      </span>
      <span v-if="refusal" class="text-destructive/90 flex items-start gap-1.5 text-xs text-pretty">
        <CircleSlash class="mt-px size-3 shrink-0" />
        {{ refusal }}
      </span>
    </span>
  </label>
</template>
