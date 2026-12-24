import type { SettingChannel } from "@capuchoo/core";
import type { AppSetting } from "@/domains/appSettings/appSettings.mappers";
import { ownValue, previewChange, type ValueChange } from "../../utils/config/valueChange";
import { draftOf, readDraft, type ValueDraft } from "../../utils/config/valueDraft";
import { useSettingWrites } from "./useSettingWrites";

export interface ValueTarget {
  key: string;
  /** Null is the default. */
  channel: string | null;
  /** What to start from instead of the value it has: a switch flipped in a list. */
  start?: ValueDraft;
}

/**
 * One value being changed: what is typed, what it would do on every channel, the words production
 * asks for, and the save. When somebody changes the setting meanwhile, what was typed stays and the
 * effects are worked out again from what is true now.
 */
export function useValueEditor(options: {
  target: Ref<ValueTarget | null>;
  settings: () => readonly AppSetting[];
  channels: () => readonly SettingChannel[];
}) {
  const { t } = useI18n();
  const snackbar = useSnackbar();
  const writes = useSettingWrites();

  /** The target outlives the sheet's closing animation, so its content does not vanish mid-way. */
  const shown = shallowRef<ValueTarget | null>(null);
  const draft = ref<ValueDraft>("");
  const follows = ref(false);
  const typed = ref("");

  const setting = computed(
    () => options.settings().find((row) => row.key === shown.value?.key) ?? null,
  );
  const channel = computed(() => shown.value?.channel ?? null);
  const isOwn = computed(
    () =>
      setting.value !== null &&
      channel.value !== null &&
      ownValue(setting.value, channel.value) !== null,
  );

  watch(
    options.target,
    (target) => {
      if (!target) return;
      shown.value = target;
      writes.forget();
      follows.value = false;
      typed.value = "";
      const current = setting.value;
      if (!current) return;
      const held = target.channel === null ? null : ownValue(current, target.channel);
      draft.value = target.start ?? draftOf(held ?? current.default);
    },
    { immediate: true },
  );

  const read = computed(() =>
    setting.value ? readDraft(setting.value, draft.value) : { value: null, problem: null },
  );

  const change = computed<ValueChange | null>(() => {
    if (channel.value !== null && follows.value) return { channel: channel.value, value: null };
    return read.value.value === null ? null : { channel: channel.value, value: read.value.value };
  });

  const preview = computed(() =>
    setting.value && change.value
      ? previewChange(options.channels(), setting.value, change.value)
      : null,
  );

  const phrase = computed(() => {
    const refused = writes.refusal.value;
    return refused?.kind === "confirm" ? refused.phrase : (preview.value?.phrase ?? null);
  });

  watch([draft, follows], () => writes.forget());
  watch(phrase, () => {
    typed.value = "";
  });

  const ready = computed(
    () =>
      preview.value !== null &&
      !preview.value.same &&
      (phrase.value === null || typed.value.trim() === phrase.value) &&
      !writes.busy.value,
  );

  function close(): void {
    options.target.value = null;
  }

  async function save(): Promise<void> {
    const current = setting.value;
    if (!ready.value || !current || !change.value) return;
    if (!(await writes.changeValue(current, change.value, phrase.value))) return;
    close();
    void snackbar.show({ message: t("config.saved", { key: current.key }) });
  }

  return {
    open: computed(() => options.target.value !== null),
    setting,
    channel,
    isOwn,
    draft,
    follows,
    typed,
    problem: computed(() => (follows.value ? null : read.value.problem)),
    preview,
    phrase,
    ready,
    busy: writes.busy,
    message: writes.message,
    save,
    close,
  };
}
