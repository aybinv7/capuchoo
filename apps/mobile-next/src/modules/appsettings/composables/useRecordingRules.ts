import type { RecordingMode, RecordingTrigger } from "@capuchoo/core";
import {
  listRecordingRules,
  removeRecordingRule,
  saveRecordingRules,
  toRecordingRule,
  upsertRecordingRule,
  type RecordingRuleRow,
} from "@/domains/recording/recording.repository";
import { appLayer, parsePatch, withChange } from "@/domains/recording/recordingPolicy";
import { useAccess } from "@/shared/access/useAccess";
import { recordingApi } from "@/shared/api/recording";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

/**
 * What the app's devices record: the app layer the phone edits - mode, triggers, Wi-Fi only - and
 * the channel and device overrides on top, each removable. Rules are fetched on open and each
 * change is written back from the server's answer, so the screen shows what the server holds.
 * Reads `recording_rule`, `channel` and `device`.
 */
export function useRecordingRules() {
  const { app } = useWorkspace();
  const access = useAccess();
  const failure = useApiFailure();
  const snackbar = useSnackbar();
  const haptics = useHaptics();
  const { t } = useI18n();
  const loading = ref(false);
  const error = ref<string | null>(null);
  const busy = ref(false);

  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      if (!current) return [];
      return listRecordingRules(getDatabase().db, current.accountId, current.id);
    },
    {
      tables: ["recording_rule", "channel", "device"],
      queryKey: () => ["app-settings:rules", app.value?.accountId, app.value?.id],
      debounce: 50,
    },
  );

  function scope() {
    const current = app.value;
    const credentials = current ? credentialsOf(current.accountId) : null;
    return current && credentials
      ? { accountId: current.accountId, appId: current.id, credentials }
      : null;
  }

  async function refresh(): Promise<void> {
    const target = scope();
    if (!target || loading.value) return;
    loading.value = true;
    try {
      const response = await recordingApi.rules(target.credentials, target.appId);
      await saveRecordingRules(
        rdb,
        target.accountId,
        target.appId,
        (response.rules ?? []).map((row) => toRecordingRule(target.accountId, target.appId, row)),
      );
      error.value = null;
    } catch (cause) {
      error.value = failure.describe(cause);
    } finally {
      loading.value = false;
    }
  }

  const rules = computed(() => query.data.value ?? []);
  const appRule = computed(() => rules.value.find((rule) => rule.scope === "app") ?? null);
  const appPatch = computed(() => parsePatch(appRule.value?.policy));
  const layer = computed(() => appLayer(appPatch.value));
  const overrides = computed(() => rules.value.filter((rule) => rule.scope !== "app"));

  async function run(task: () => Promise<void>, done: string): Promise<void> {
    if (busy.value) return;
    busy.value = true;
    try {
      await task();
      haptics.confirm();
      void snackbar.show({ message: done });
    } catch (cause) {
      void snackbar.show({ message: failure.describe(cause) });
    } finally {
      busy.value = false;
    }
  }

  function changeApp(change: Parameters<typeof withChange>[1]): Promise<void> {
    return run(async () => {
      const target = scope();
      if (!target) return;
      const response = await recordingApi.change(target.credentials, target.appId, {
        scope: "app",
        policy: withChange(appPatch.value, change),
      });
      await upsertRecordingRule(
        rdb,
        toRecordingRule(target.accountId, target.appId, response.rule),
      );
    }, t("recording.saved"));
  }

  function remove(rule: RecordingRuleRow): Promise<void> {
    return run(async () => {
      const target = scope();
      if (!target) return;
      await recordingApi.remove(target.credentials, rule.id);
      await removeRecordingRule(rdb, target.accountId, rule.id);
    }, t("recording.removed"));
  }

  function endLive(rule: RecordingRuleRow): Promise<void> {
    return run(async () => {
      const target = scope();
      if (!target) return;
      const response = await recordingApi.change(target.credentials, target.appId, {
        scope: rule.scope,
        ...(rule.channel_id ? { channel_id: rule.channel_id } : {}),
        ...(rule.device_uuid ? { device_id: rule.device_uuid } : {}),
        live_minutes: null,
      });
      await upsertRecordingRule(
        rdb,
        toRecordingRule(target.accountId, target.appId, response.rule),
      );
    }, t("recording.liveEnded"));
  }

  onMounted(refresh);

  return {
    layer,
    overrides,
    loading,
    error,
    busy,
    canEdit: computed(() => access.allows("developer")),
    refresh,
    setMode: (mode: RecordingMode) => changeApp({ mode }),
    setWifiOnly: (wifiOnly: boolean) => changeApp({ wifiOnly }),
    toggleTrigger: (trigger: RecordingTrigger, on: boolean) =>
      changeApp({
        triggers: on
          ? [...new Set([...layer.value.triggers, trigger])]
          : layer.value.triggers.filter((item) => item !== trigger),
      }),
    remove,
    endLive,
  };
}
