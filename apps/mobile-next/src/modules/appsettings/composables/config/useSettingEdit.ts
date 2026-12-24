import type { AppSetting } from "@/domains/appSettings/appSettings.mappers";
import {
  definitionOf,
  editedFields,
  firstMisfit,
  newDefinition,
  rebased,
  shapeOf,
  shapeProblem,
  type DefinitionDraft,
} from "../../utils/config/definitionDraft";
import { useSettingWrites } from "./useSettingWrites";

/**
 * What a setting is, being edited. Only the parts the person changed are sent, and a definition that
 * moves on the server meanwhile is taken in underneath them.
 */
export function useSettingEdit(setting: () => AppSetting | null) {
  const writes = useSettingWrites();
  const base = shallowRef<DefinitionDraft | null>(null);
  const draft = ref<DefinitionDraft>(newDefinition());

  watch(
    setting,
    (current) => {
      if (!current) return;
      const next = definitionOf(current);
      draft.value = base.value ? rebased(draft.value, base.value, next) : definitionOf(current);
      base.value = next;
    },
    { immediate: true },
  );

  const fields = computed(() => (base.value ? editedFields(draft.value, base.value) : []));
  const problem = computed(() => shapeProblem(draft.value));
  const misfit = computed(() => {
    const current = setting();
    return current && problem.value === null ? firstMisfit(current, shapeOf(draft.value)) : null;
  });
  const ready = computed(
    () =>
      fields.value.length > 0 &&
      problem.value === null &&
      misfit.value === null &&
      !writes.busy.value,
  );

  async function save(): Promise<boolean> {
    const current = setting();
    if (!ready.value || !current) return false;
    const definition = {
      ...shapeOf(draft.value),
      description: draft.value.description.trim(),
    };
    return writes.edit(
      current,
      Object.fromEntries(fields.value.map((field) => [field, definition[field]])),
    );
  }

  return {
    draft,
    problem,
    misfit,
    ready,
    dirty: computed(() => fields.value.length > 0),
    busy: writes.busy,
    message: writes.message,
    save,
  };
}
