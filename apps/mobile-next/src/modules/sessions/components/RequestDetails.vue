<template>
  <div class="flex flex-col gap-3 px-6">
    <div class="flex flex-wrap gap-2">
      <M3Chip kind="assist" :label="t('replay.copy.url')" @click="copyUrl">
        <template #icon><i-ms-link-rounded /></template>
      </M3Chip>
      <M3Chip kind="assist" :label="t('replay.copy.curl')" @click="copyCurl">
        <template #icon><i-ms-terminal-rounded /></template>
      </M3Chip>
      <M3Chip
        v-if="props.entry.responseBody"
        kind="assist"
        :label="t('replay.copy.response')"
        @click="copyResponse"
      >
        <template #icon><i-ms-data-object-rounded /></template>
      </M3Chip>
    </div>

    <div class="flex flex-wrap items-center gap-2" dir="ltr">
      <span class="mono type-label-large text-on-surface">{{ props.entry.method }}</span>
      <span
        class="mono type-label-large rounded-sm px-2 py-0.5"
        :class="
          failed
            ? 'bg-rec-container text-on-rec-container'
            : 'bg-success-container text-on-success-container'
        "
      >
        {{ props.entry.status ?? t("replay.request.noStatus") }}
      </span>
      <span class="mono type-label-medium text-on-surface-variant">
        {{ Math.round(props.entry.duration) }} ms
      </span>
    </div>
    <p class="mono type-body-medium m-0 break-all text-on-surface" dir="ltr">
      {{ props.entry.url }}
    </p>
    <p v-if="props.entry.error" class="type-body-medium m-0 text-rec" role="alert">
      {{ props.entry.error }}
    </p>

    <M3List variant="segmented" accordion>
      <M3ListItem
        v-for="part in parts"
        :key="part.key"
        :headline="part.title"
        :supporting="part.summary"
      >
        <template #details>
          <pre
            class="mono type-body-small m-0 max-h-64 overflow-auto whitespace-pre-wrap break-all px-4 pb-3 text-on-surface-variant"
            dir="ltr"
            >{{ part.body }}</pre>
        </template>
      </M3ListItem>
    </M3List>
  </div>
</template>

<script setup lang="ts">
import type { NetworkLaneEntry } from "@capuchoo/replay";
import { useCopy } from "../composables/useCopy";
import { curlCommand } from "../utils/activityText";

const BODY_PREVIEW = 8_000;

/** A request that failed: what was asked, what came back, and the means to run it again by hand. */
const props = defineProps<{ entry: NetworkLaneEntry }>();
const { t } = useI18n();
const { copy } = useCopy();

const failed = computed(
  () => props.entry.error !== null || props.entry.status === null || props.entry.status >= 400,
);

const headersText = (headers: Record<string, string>) =>
  Object.entries(headers)
    .map(([name, value]) => `${name}: ${value}`)
    .join("\n");
const preview = (body: string) =>
  body.length > BODY_PREVIEW ? `${body.slice(0, BODY_PREVIEW)}\n…` : body;

const parts = computed(() => {
  const entry = props.entry;
  const list: Array<{ key: string; title: string; summary: string; body: string }> = [];
  const requestHeaders = Object.keys(entry.requestHeaders).length;
  const responseHeaders = Object.keys(entry.responseHeaders).length;
  if (requestHeaders > 0)
    list.push({
      key: "request-headers",
      title: t("replay.request.requestHeaders"),
      summary: t("replay.request.headerCount", { count: requestHeaders }, requestHeaders),
      body: headersText(entry.requestHeaders),
    });
  if (entry.requestBody)
    list.push({
      key: "request-body",
      title: t("replay.request.requestBody"),
      summary: t("replay.request.characters", { count: entry.requestBody.length }),
      body: preview(entry.requestBody),
    });
  if (responseHeaders > 0)
    list.push({
      key: "response-headers",
      title: t("replay.request.responseHeaders"),
      summary: t("replay.request.headerCount", { count: responseHeaders }, responseHeaders),
      body: headersText(entry.responseHeaders),
    });
  if (entry.responseBody)
    list.push({
      key: "response-body",
      title: t("replay.request.responseBody"),
      summary: t("replay.request.characters", { count: entry.responseBody.length }),
      body: preview(entry.responseBody),
    });
  return list;
});

function copyUrl(): void {
  void copy(props.entry.url, t("replay.copy.what.url"));
}

function copyCurl(): void {
  void copy(curlCommand(props.entry), t("replay.copy.what.curl"));
}

function copyResponse(): void {
  if (props.entry.responseBody) void copy(props.entry.responseBody, t("replay.copy.what.response"));
}
</script>
