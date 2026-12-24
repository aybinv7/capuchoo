import { productionPhrase, settingEffects, type SettingChannel } from "@capuchoo/core";
import {
  keyProblem,
  newDefinition,
  shapeOf,
  shapeProblem,
} from "../../utils/config/definitionDraft";
import { readDraft } from "../../utils/config/valueDraft";
import { useSettingWrites } from "./useSettingWrites";

/** A setting being added: its definition, its default, and the words production asks for. */
export function useNewSetting(options: {
  taken: () => readonly string[];
  channels: () => readonly SettingChannel[];
}) {
  const writes = useSettingWrites();
  const draft = ref(newDefinition());
  const typed = ref("");
  const untouched = JSON.stringify(newDefinition());

  const shape = computed(() => shapeOf(draft.value));
  const read = computed(() => readDraft(shape.value, draft.value.value));
  const problems = computed(() => ({
    key: keyProblem(draft.value.key, options.taken()),
    shape: shapeProblem(draft.value),
    value: draft.value.value === "" ? null : read.value.problem,
  }));

  const phrase = computed(() => {
    const refused = writes.refusal.value;
    if (refused?.kind === "confirm") return refused.phrase;
    return productionPhrase(
      settingEffects(options.channels(), null, { default: read.value.value ?? "", channels: {} }),
    );
  });

  watch(draft, () => writes.forget(), { deep: true });
  watch(phrase, () => {
    typed.value = "";
  });

  const ready = computed(
    () =>
      draft.value.key !== "" &&
      problems.value.key === null &&
      problems.value.shape === null &&
      read.value.value !== null &&
      (phrase.value === null || typed.value.trim() === phrase.value) &&
      !writes.busy.value,
  );

  async function save(): Promise<boolean> {
    const { value } = read.value;
    if (!ready.value || value === null) return false;
    const { key, description } = draft.value;
    return writes.create({
      ...shape.value,
      key,
      description: description.trim(),
      value,
      confirm: phrase.value,
    });
  }

  return {
    draft,
    shape,
    typed,
    problems,
    phrase,
    ready,
    dirty: computed(() => JSON.stringify(draft.value) !== untouched),
    busy: writes.busy,
    message: writes.message,
    save,
  };
}
