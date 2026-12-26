<template>
  <M3BottomSheet
    :open="props.open"
    :label="t('replay.facts')"
    @update:open="emit('update:open', $event)"
  >
    <div class="flex flex-col gap-6 px-6 pb-6">
      <header class="flex flex-col items-center gap-2 pt-1 text-center">
        <M3Shape
          shape="cookie9Sided"
          class="flex size-16 items-center justify-center bg-secondary-container text-on-secondary-container"
          aria-hidden="true"
        >
          <i-ms-person-outline-rounded v-if="person" class="size-7" />
          <i-ms-phone-android-outline-rounded v-else class="size-7" />
        </M3Shape>
        <h2 class="type-title-large m-0 max-w-full break-words text-on-surface" dir="auto">
          {{ person ?? props.title }}
        </h2>
        <span v-if="person" class="type-body-large break-words text-on-surface">
          {{ props.title }}
        </span>
        <span v-if="system" class="type-body-medium text-on-surface-variant">{{ system }}</span>
        <div class="flex flex-wrap justify-center gap-2 pt-1">
          <span
            v-if="props.session.version_name"
            class="mono type-label-large rounded-full bg-surface-container-highest px-3 py-1 text-on-surface"
            dir="ltr"
          >
            v{{ props.session.version_name }}
          </span>
          <span
            v-if="props.session.channel"
            class="type-label-large rounded-full bg-surface-container-highest px-3 py-1 text-on-surface"
          >
            {{ props.session.channel }}
          </span>
          <span
            v-if="props.session.live"
            class="type-label-large rounded-full bg-live-container px-3 py-1 text-on-live-container"
          >
            {{ t("replay.info.live") }}
          </span>
        </div>
      </header>

      <M3ButtonGroup class="self-center" size="m" :label="t('replay.sheet.actions')">
        <M3IconButton
          size="m"
          variant="tonal"
          :label="t('replay.share.session')"
          @click="emit('share')"
        >
          <i-ms-share-outline-rounded />
        </M3IconButton>
        <M3IconButton
          size="m"
          variant="tonal"
          :label="t('replay.copy.deviceId')"
          @click="copyDevice"
        >
          <i-ms-fingerprint-rounded />
        </M3IconButton>
        <template v-if="props.session.device_uuid">
          <M3IconButton
            size="m"
            variant="tonal"
            :label="t('live.watch')"
            @click="emit('device', 'live')"
          >
            <i-ms-sensors-rounded />
          </M3IconButton>
          <M3IconButton
            v-if="props.canAssist"
            size="m"
            variant="tonal"
            :label="t('live.assist')"
            @click="emit('device', 'assist')"
          >
            <i-ms-support-agent-rounded />
          </M3IconButton>
        </template>
      </M3ButtonGroup>

      <figure
        v-if="props.session.note"
        class="bevel m-0 flex flex-col gap-2 rounded-xl bg-surface-container-high p-4"
      >
        <i-ms-format-quote-rounded class="size-6 text-on-surface-variant" aria-hidden="true" />
        <blockquote class="type-body-large m-0 whitespace-pre-wrap break-words text-on-surface">
          {{ props.session.note }}
        </blockquote>
        <figcaption class="type-label-medium text-on-surface-variant">
          {{ t("replay.note") }}
        </figcaption>
      </figure>

      <section v-if="person" class="flex flex-col gap-2">
        <h3 class="type-title-small-emphasized m-0 px-2 text-primary">{{ t("person.title") }}</h3>
        <PersonCard :owner="props.owner" />
        <p class="type-body-small m-0 px-2 text-on-surface-variant">{{ t("person.now") }}</p>
      </section>

      <FactList v-if="attached.length > 0" :facts="attached" />
      <FactList :facts="facts" />
    </div>
  </M3BottomSheet>
</template>

<script setup lang="ts">
import type { ServerRecording } from "@/shared/api/types";
import {
  formatBytes,
  formatCount,
  formatDuration,
  formatRelative,
} from "@/shared/utils/format/format";
import { useCopy } from "@/shared/composables/clipboard/useCopy";
import PersonCard from "@/shared/components/identity/PersonCard.vue";
import FactList, { type Fact } from "@/shared/components/layout/FactList.vue";
import { attributeFacts } from "@/shared/utils/device/attributeFacts";
import type { DeviceOwner } from "@/shared/utils/device/deviceOwner";

/**
 * The session itself, one tap from the replay: who is on the phone and which phone, the build, the
 * reporter's note, and what to do with it - share it, copy the device's id, watch or assist that
 * device now.
 */
const props = defineProps<{
  open: boolean;
  /** The device the session was recorded on; the replay has no bar to carry it. */
  title: string;
  session: ServerRecording;
  owner: DeviceOwner;
  /** Everything else the app attached to the phone. */
  attributes: readonly [key: string, value: unknown][];
  canAssist: boolean;
}>();
const emit = defineEmits<{
  "update:open": [open: boolean];
  share: [];
  device: [kind: "live" | "assist"];
}>();
const { t, locale } = useI18n();
const { copy } = useCopy();

const text = (value: unknown) => (typeof value === "string" && value ? value : null);
const device = computed(() => props.session.device ?? {});
const person = computed(() => props.owner.name ?? props.owner.email);
const attached = computed(() => attributeFacts(props.attributes));

const system = computed(() => {
  const maker = text(device.value.manufacturer);
  const os = text(device.value.osVersion);
  const platform = props.session.platform;
  return [maker, os ? `${platform} ${os}` : platform].filter(Boolean).join(" · ");
});

const facts = computed<Fact[]>(() => {
  const session = props.session;
  const list: Fact[] = [
    {
      key: "recorded",
      title: t("replay.recorded"),
      value: formatRelative(session.started_at, locale.value),
    },
    {
      key: "duration",
      title: t("replay.info.duration"),
      value: `${formatDuration(session.duration_ms)} · ${formatBytes(session.size_bytes, locale.value)}`,
    },
    {
      key: "errors",
      title: t("replay.info.errors"),
      value: formatCount(session.error_count, locale.value),
    },
    { key: "device", title: t("replay.info.deviceId"), value: session.device_id, mono: true },
  ];
  const webview = text(device.value.webview);
  if (webview)
    list.push({ key: "webview", title: t("replay.info.webview"), value: webview, mono: true });
  const screen = device.value.screen as
    | { width?: unknown; height?: unknown; dpr?: unknown }
    | undefined;
  if (screen && typeof screen.width === "number" && typeof screen.height === "number")
    list.push({
      key: "screen",
      title: t("replay.info.screen"),
      value: `${screen.width} × ${screen.height}${typeof screen.dpr === "number" ? ` @${screen.dpr}x` : ""}`,
      mono: true,
    });
  return list;
});

function copyDevice(): void {
  void copy(props.session.device_id, t("replay.copy.what.deviceId"));
}
</script>
