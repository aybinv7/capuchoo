<script setup lang="ts">
import { APP_ICON_LIMITS } from "@capuchoo/core";
import { ImageUp, Trash2 } from "@lucide/vue";
import { computed, ref, useTemplateRef } from "vue";
import { toast } from "vue-sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { errorMessage } from "@/shared/api/errors";
import AppIcon from "@/shared/components/AppIcon.vue";
import type { AppDetail } from "@/shared/types/session";
import { cn } from "@/lib/utils";
import { readIconFile, type useAppIcon } from "../composables/useAppIcon";
import SettingsSection from "./SettingsSection.vue";

const props = defineProps<{
  app: AppDetail;
  editable: boolean;
  icon: ReturnType<typeof useAppIcon>;
}>();

const ACCEPT = "image/png,image/jpeg,image/webp";
const picker = useTemplateRef<HTMLInputElement>("picker");
const refusal = ref<string | null>(null);
const dragging = ref(false);

const pending = computed(
  () => props.icon.upload.isPending.value || props.icon.remove.isPending.value,
);
const hasIcon = computed(() => Boolean(props.app.icon_url));
const requirements = `PNG, JPEG or WebP · square · ${APP_ICON_LIMITS.minSide}–${APP_ICON_LIMITS.maxSide} px · up to ${APP_ICON_LIMITS.maxBytes / 1024} KB`;

const origin = computed(() => {
  if (props.app.icon_source === "cli")
    return "Set by a deploy, from the flavour's launcher artwork.";
  if (props.app.icon_source === "dashboard")
    return "Uploaded here. Deploys leave it alone; capuchoo app icon replaces it.";
  if (props.app.icon_url) return "An external image.";
  return "No icon yet: the app's initials stand in for it. A deploy adds the flavour's icon.";
});

async function send(file: File | undefined) {
  if (!file || !props.editable || pending.value) return;
  refusal.value = null;
  try {
    await readIconFile(file);
    const result = await props.icon.upload.mutateAsync(file);
    toast.success(result.changed ? "Icon updated" : "That is already the app's icon");
  } catch (error) {
    refusal.value = errorMessage(error);
  }
}

function picked(event: Event) {
  const input = event.target as HTMLInputElement;
  void send(input.files?.[0]);
  input.value = "";
}

function dropped(event: DragEvent) {
  dragging.value = false;
  void send(event.dataTransfer?.files[0]);
}

function remove() {
  refusal.value = null;
  props.icon.remove.mutate(undefined, { onSuccess: () => toast.success("Icon removed") });
}
</script>

<template>
  <SettingsSection
    title="Icon"
    description="Shown wherever the app is named: this dashboard and the phone app."
  >
    <div class="flex flex-wrap items-center gap-5">
      <button
        type="button"
        :disabled="!props.editable || pending"
        :aria-label="hasIcon ? 'Replace the icon' : 'Upload an icon'"
        :class="
          cn(
            'group focus-visible:ring-ring/50 relative rounded-2xl outline-none focus-visible:ring-3 disabled:cursor-default',
            props.editable && 'cursor-pointer',
            dragging && 'ring-primary ring-2 ring-offset-2 ring-offset-background',
          )
        "
        @click="picker?.click()"
        @dragover.prevent="props.editable && (dragging = true)"
        @dragleave="dragging = false"
        @drop.prevent="dropped"
      >
        <AppIcon
          :name="props.app.name"
          :icon-url="props.app.icon_url"
          class="size-20 rounded-2xl border"
          fallback-class="text-xl"
        />
        <span
          v-if="props.editable"
          class="bg-background/80 absolute inset-0 flex items-center justify-center rounded-2xl opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          <Spinner v-if="pending" />
          <ImageUp v-else class="size-5" />
        </span>
      </button>

      <div class="min-w-0 flex-1 space-y-1 text-sm">
        <p>{{ origin }}</p>
        <p class="text-muted-foreground text-xs">{{ requirements }}</p>
        <p v-if="refusal" class="text-destructive text-xs" role="alert">{{ refusal }}</p>
      </div>

      <input
        ref="picker"
        type="file"
        :accept="ACCEPT"
        class="hidden"
        tabindex="-1"
        @change="picked"
      />
    </div>

    <template v-if="props.editable" #footer>
      <Button v-if="hasIcon" variant="ghost" :disabled="pending" @click="remove">
        <Trash2 />
        Remove
      </Button>
      <Button variant="outline" :disabled="pending" @click="picker?.click()">
        <Spinner v-if="props.icon.upload.isPending.value" />
        <ImageUp v-else />
        {{ hasIcon ? "Replace" : "Upload" }}
      </Button>
    </template>
  </SettingsSection>
</template>
