<template>
  <header class="flex flex-col gap-3 px-1" data-page-title>
    <span class="type-label-large flex items-center gap-2 text-on-surface-variant">
      <M3Shape
        :shape="props.kind === 'native' ? 'square' : 'circle'"
        class="size-6 bg-surface-container-highest text-on-surface-variant"
      >
        <i-ms-android-rounded v-if="props.kind === 'native'" class="size-4" />
        <i-ms-web-rounded v-else class="size-4" />
      </M3Shape>
      <span>{{ t(props.kind === "native" ? "builds.kind.native" : "builds.kind.bundle") }}</span>
      <span aria-hidden="true">·</span>
      <span class="flex items-center gap-1.5">
        <span
          class="size-2 rounded-full"
          :class="ENVIRONMENT_DOTS[flavourKey(props.flavour)]"
          aria-hidden="true"
        />
        {{ t(`environments.${flavourKey(props.flavour)}`) }}
      </span>
    </span>

    <h1 class="mono type-headline-medium m-0 break-all text-on-surface" dir="ltr">
      {{ props.versionName }}
    </h1>

    <div class="flex flex-wrap items-center gap-2">
      <span
        v-if="props.versionCode != null"
        class="mono type-label-large rounded-full bg-surface-container-high px-3 py-1 text-on-surface"
        dir="ltr"
        >{{ t("builds.code", { code: props.versionCode }) }}</span
      >
      <span
        v-if="props.serving.length > 0"
        class="type-label-large inline-flex min-w-0 items-center gap-1.5 rounded-full bg-live-container px-3 py-1 text-on-live-container"
      >
        <i-ms-sensors-rounded class="size-4 shrink-0" />
        <span class="truncate">{{
          t("builds.liveOn", { channels: props.serving.join(", ") })
        }}</span>
      </span>
      <span
        v-else
        class="type-label-large rounded-full bg-surface-container-high px-3 py-1 text-on-surface-variant"
        >{{ t("builds.notLive") }}</span
      >
      <span
        v-if="props.required"
        class="type-label-large inline-flex items-center gap-1.5 rounded-full bg-warning-container px-3 py-1 text-on-warning-container"
      >
        <i-ms-priority-high-rounded class="size-4" />
        {{ t("builds.required") }}
      </span>
    </div>
  </header>
</template>

<script setup lang="ts">
import type { Environment } from "@/shared/database/schema";
import { flavourKey } from "../composables/useFlavours";
import { ENVIRONMENT_DOTS } from "../utils/environment";

/**
 * Who this build is, in the order a person asks: what kind and for which environment, the version
 * - whole, wrapped rather than cut, since the cut-off part is what tells two builds apart - and
 * then whether anyone runs it.
 */
const props = defineProps<{
  kind: "native" | "bundle";
  versionName: string;
  versionCode: number | null;
  flavour: Environment | null;
  serving: readonly string[];
  required: boolean;
}>();
const { t } = useI18n();
</script>
