<script setup lang="ts">
import { computed, ref } from "vue";
import { toast } from "vue-sonner";
import { Switch } from "@/components/ui/switch";
import ConfirmDialog from "@/shared/components/ConfirmDialog.vue";
import type { AppDetail } from "@/shared/types/session";
import type { useAppGeneral } from "../composables/useAppGeneral";
import SettingsSection from "./SettingsSection.vue";

const props = defineProps<{
  app: AppDetail;
  editable: boolean;
  sharing: ReturnType<typeof useAppGeneral>["sharing"];
}>();

const open = ref(false);
const shared = computed(() => props.app.shared_builds_from !== null);

function ask() {
  props.sharing.reset();
  open.value = true;
}

function confirm() {
  const on = !shared.value;
  props.sharing.mutate(on, {
    onSuccess: (app) => {
      open.value = false;
      toast.success(
        on
          ? `One build for every channel, from build ${app.shared_builds_from}`
          : "Each channel serves its own flavour again",
      );
    },
  });
}
</script>

<template>
  <SettingsSection
    title="One build for every channel"
    description="Lets a build tested on dev be promoted to staging and prod without building it again."
  >
    <template #actions>
      <Switch
        :model-value="shared"
        :disabled="!props.editable || props.sharing.isPending.value"
        aria-label="One build for every channel"
        @update:model-value="ask"
      />
    </template>
    <div class="text-muted-foreground max-w-2xl space-y-2 text-sm text-pretty">
      <p>
        Off by default, and a channel then refuses another flavour's build. The refusal protects
        apps whose staging build talks to another server, carries other keys or has another
        application id: that build must never reach prod.
      </p>
      <p>Turn it on only when the flavours are the same app with the same servers and keys.</p>
      <p v-if="shared" class="text-foreground">
        Native builds are numbered together for all channels since build
        <span class="font-mono">{{ props.app.shared_builds_from }}</span>. Older ones stay on their
        own channel.
      </p>
    </div>

    <ConfirmDialog
      v-model:open="open"
      :title="shared ? 'Build per channel again?' : 'Use one build for every channel?'"
      :confirm-label="shared ? 'Turn off' : 'Turn on'"
      :pending="props.sharing.isPending.value"
      :error="props.sharing.error.value"
      @confirm="confirm"
    >
      <ul class="text-muted-foreground list-disc space-y-1.5 pl-5 text-sm text-pretty">
        <template v-if="shared">
          <li>A channel refuses another flavour's build again, so nothing can be promoted.</li>
          <li>What each channel serves now stays in place.</li>
        </template>
        <template v-else>
          <li>
            The next native build, whatever its channel, takes a number above every build this app
            has. Builds are numbered together from there.
          </li>
          <li>Builds published before keep their number and stay on their own channel.</li>
          <li>
            A phone stays on the channel that delivered its build. One that installs a build and was
            never seen before joins the furthest channel serving it: prod, then staging, then dev.
          </li>
          <li>
            Dev builds must be signed with the key prod builds use: a phone refuses an update signed
            with another one.
          </li>
        </template>
      </ul>
    </ConfirmDialog>
  </SettingsSection>
</template>
