<template>
  <AppPage :title="t('live.title')" :subtitle="name" name="live" back>
    <template #actions>
      <M3IconButton v-if="canAssist" :label="t('live.assist')" @click="openAssist">
        <i-ms-support-agent-rounded />
      </M3IconButton>
    </template>

    <LiveStage
      ref="stageView"
      :ready="live.ready.value"
      :viewport="live.viewport.value"
      :scale="live.scale.value"
      :touch="live.touch.value"
    >
      <div
        v-if="!live.ready.value"
        class="flex max-w-72 flex-col items-center gap-3 px-6 text-center"
        role="status"
      >
        <M3LoadingIndicator v-if="waiting" :label="t(`live.state.${screen.state.value}`)" />
        <i-ms-sensors-off-rounded
          v-else
          class="size-8 text-on-surface-variant"
          aria-hidden="true"
        />
        <span class="type-title-small text-on-surface">{{ headline }}</span>
        <span v-if="text" class="type-body-small text-on-surface-variant">{{ text }}</span>
      </div>
    </LiveStage>

    <div class="flex flex-col gap-3 px-4 pt-3 pb-24">
      <div class="flex items-center gap-2">
        <M3Chip
          kind="assist"
          :label="t(`live.state.${screen.state.value}`)"
          :aria-label="t(`live.state.${screen.state.value}`)"
        >
          <template #icon>
            <i-ms-radio-button-checked-rounded
              :class="screen.state.value === 'streaming' ? 'text-live' : 'text-on-surface-variant'"
            />
          </template>
        </M3Chip>
        <span v-if="rate" class="type-label-medium mono text-on-surface-variant">{{ rate }}</span>
      </div>
      <p v-if="!deviceUuid" class="type-body-medium m-0 text-rec" role="alert">
        {{ t("live.noDevice") }}
      </p>
      <LiveSwitch
        v-else
        :live="switcher.live.value"
        :remaining-ms="switcher.remainingMs.value"
        :can-switch="switcher.canSwitch.value"
        :pending="switcher.pending.value"
        @go="switcher.goLive"
      />
    </div>
  </AppPage>
</template>

<script setup lang="ts">
import type { Router } from "framework7/types";
import { useAccess } from "@/shared/access/useAccess";
import { formatBytes } from "@/shared/utils/format/format";
import LiveStage from "../components/LiveStage.vue";
import LiveSwitch from "../components/LiveSwitch.vue";
import { useLiveWatchScreen } from "../composables/useLiveWatchScreen";

const { f7route, f7router } = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();
const { t, locale } = useI18n();
const access = useAccess();

const deviceUuid = String(f7route.params.device ?? "");
const recordingId = typeof f7route.query.session === "string" ? f7route.query.session : null;
const name = typeof f7route.query.name === "string" ? f7route.query.name : undefined;

const stageView = useTemplateRef<InstanceType<typeof LiveStage>>("stageView");
const screen = useLiveWatchScreen({
  deviceUuid,
  recordingId,
  root: computed(() => stageView.value?.root ?? null),
  stage: computed(() => stageView.value?.stage ?? null),
});
const { switcher, live } = screen;

const canAssist = computed(() => Boolean(deviceUuid) && access.allows("tester"));
const waiting = computed(
  () => screen.state.value === "connecting" || screen.state.value === "streaming",
);
const headline = computed(() =>
  screen.state.value === "off" ? t("live.offHeadline") : t(`live.state.${screen.state.value}`),
);
const text = computed(() => {
  if (screen.state.value === "off") return switcher.canSwitch.value ? t("live.offText") : null;
  return screen.state.value === "waiting" ? t("live.waitingText") : null;
});
const rate = computed(() =>
  screen.rate.value === null
    ? null
    : t("live.rate", { rate: formatBytes(screen.rate.value, locale.value) }),
);

function openAssist(): void {
  const query = new URLSearchParams();
  if (name) query.set("name", name);
  f7router.navigate(`/assist/${encodeURIComponent(deviceUuid)}/?${query.toString()}`);
}
</script>
