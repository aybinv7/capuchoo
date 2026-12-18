<template>
  <AppPage :title="t('assist.title')" :subtitle="name" name="assist" back>
    <template #actions>
      <M3IconButton
        v-if="session.phase.value !== 'ended'"
        :label="t('assist.end')"
        @click="confirmEnd"
      >
        <i-ms-call-end-rounded class="text-rec" />
      </M3IconButton>
    </template>

    <LiveStage
      ref="stageView"
      interactive
      :ready="live.ready.value"
      :viewport="live.viewport.value"
      :scale="live.scale.value"
      :controlling="screen.controlling.value"
      :touch="live.touch.value"
      :blocked="session.blocked.value"
      @pointer="screen.gestures.pointer"
      @pointer-off="screen.gestures.pointerOff"
      @tap="screen.gestures.tap"
      @scroll="screen.gestures.scroll"
    >
      <AssistStatus
        :phase="session.phase.value"
        :showing="live.ready.value"
        :invite-expires-at="session.info.value?.invite_expires_at ?? null"
        :outcome="session.outcome.value"
        @again="again"
      />
    </LiveStage>

    <div class="flex flex-col gap-4 px-4 pt-4 pb-24">
      <AssistControls
        v-if="session.phase.value !== 'ended'"
        :phase="session.phase.value"
        :control="session.control.value"
        @request-control="session.requestControl"
        @release-control="session.releaseControl"
        @type="session.type"
        @key="session.key"
      />
      <AssistNotices :notices="session.notices.value" />
    </div>
  </AppPage>
</template>

<script setup lang="ts">
import type { Router } from "framework7/types";
import AssistControls from "../components/AssistControls.vue";
import AssistNotices from "../components/AssistNotices.vue";
import AssistStatus from "../components/AssistStatus.vue";
import LiveStage from "../components/LiveStage.vue";
import { useAssistScreen } from "../composables/useAssistScreen";

const { f7route, f7router } = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();
const { t } = useI18n();
const dialog = useDialog();

const deviceUuid = String(f7route.params.device ?? "");
const name = typeof f7route.query.name === "string" ? f7route.query.name : undefined;

const stageView = useTemplateRef<InstanceType<typeof LiveStage>>("stageView");
const screen = useAssistScreen({
  deviceUuid,
  root: computed(() => stageView.value?.root ?? null),
  stage: computed(() => stageView.value?.stage ?? null),
});
const { session, live } = screen;

async function confirmEnd(): Promise<void> {
  const confirmed = await dialog.confirm({
    headline: t("assist.end"),
    text: t("assist.endConfirm"),
    confirmLabel: t("assist.end"),
    dismissLabel: t("assist.keep"),
  });
  if (confirmed) session.end();
}

function again(): void {
  f7router.navigate(f7route.url, { reloadCurrent: true, ignoreCache: true });
}
</script>
