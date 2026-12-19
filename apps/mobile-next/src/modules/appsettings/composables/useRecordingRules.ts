import { useMutation } from "@tanstack/vue-query";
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
import { useServerFetch } from "@/shared/query/useServerFetch";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import type { RecordingDraft } from "../utils/recordingDraft";

/**
 * What the app's devices record: the app layer - mode, triggers, Wi-Fi only - saved as one change, and
 * the channel and device overrides on top, each removable. Rules are fetched on open and each
 * change is written back from the server's answer, so the screen shows what the server holds.
 * Reads `recording_rule`, `channel` and `device`; whether the app has a production channel reads
 * `channel`.
 */
export function useRecordingRules() {
  const { app } = useWorkspace();
  const access = useAccess();
  const failure = useApiFailure();
  const snackbar = useSnackbar();
  const haptics = useHaptics();
  const { t } = useI18n();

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

  const fetch = useServerFetch({
    key: () => (app.value ? ["app-settings:rules", app.value.accountId, app.value.id] : null),
    run: async (signal) => {
      const target = scope();
      if (!target) return;
      const response = await recordingApi.rules({ ...target.credentials, signal }, target.appId);
      await saveRecordingRules(
        rdb,
        target.accountId,
        target.appId,
        (response.rules ?? []).map((row) => toRecordingRule(target.accountId, target.appId, row)),
      );
    },
  });

  const rules = computed(() => query.data.value ?? []);
  const appRule = computed(() => rules.value.find((rule) => rule.scope === "app") ?? null);
  const appPatch = computed(() => parsePatch(appRule.value?.policy));
  const layer = computed(() => appLayer(appPatch.value));
  const overrides = computed(() => rules.value.filter((rule) => rule.scope !== "app"));

  const production = useReactiveQuery(
    async () => {
      const current = app.value;
      if (!current) return false;
      const row = await getDatabase()
        .db.selectFrom("channel")
        .select("id")
        .where("account_id", "=", current.accountId)
        .where("app_id", "=", current.id)
        .where("environment", "=", "prod")
        .executeTakeFirst();
      return row !== undefined;
    },
    {
      tables: ["channel"],
      queryKey: () => ["app-settings:has-prod", app.value?.accountId, app.value?.id],
    },
  );

  const change = useMutation({
    mutationFn: ({ task }: { task: () => Promise<void>; done: string }) => task(),
    onSuccess: (_, { done }) => {
      haptics.confirm();
      void snackbar.show({ message: done });
    },
    onError: (cause) => {
      void snackbar.show({ message: failure.describe(cause) });
    },
  });

  function run(task: () => Promise<void>, done: string): Promise<boolean> {
    if (change.isPending.value) return Promise.resolve(false);
    return change.mutateAsync({ task, done }).then(
      () => true,
      () => false,
    );
  }

  /** Saves the whole draft as one change, merged over whatever else the app layer already sets. */
  function saveLayer(draft: RecordingDraft): Promise<boolean> {
    return run(async () => {
      const target = scope();
      if (!target) return;
      const response = await recordingApi.change(target.credentials, target.appId, {
        scope: "app",
        policy: withChange(appPatch.value, {
          mode: draft.mode,
          triggers: draft.triggers,
          wifiOnly: draft.wifiOnly,
        }),
      });
      await upsertRecordingRule(
        rdb,
        toRecordingRule(target.accountId, target.appId, response.rule),
      );
    }, t("recording.saved"));
  }

  function remove(rule: RecordingRuleRow): Promise<boolean> {
    return run(async () => {
      const target = scope();
      if (!target) return;
      await recordingApi.remove(target.credentials, rule.id);
      await removeRecordingRule(rdb, target.accountId, rule.id);
    }, t("recording.removed"));
  }

  function endLive(rule: RecordingRuleRow): Promise<boolean> {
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

  return {
    layer,
    overrides,
    loading: fetch.loading,
    error: fetch.error,
    busy: change.isPending,
    canEdit: computed(() => access.allows("developer")),
    hasProduction: computed(() => production.data.value === true),
    refresh: fetch.refresh,
    saveLayer,
    remove,
    endLive,
  };
}
