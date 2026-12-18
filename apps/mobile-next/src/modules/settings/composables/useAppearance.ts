import { markRaw } from "vue";
import AutoIcon from "~icons/material-symbols/brightness-auto-outline-rounded";
import DarkIcon from "~icons/material-symbols/dark-mode-outline-rounded";
import LightIcon from "~icons/material-symbols/light-mode-outline-rounded";
import type { ChoiceOption } from "@/modules/settings/types";
import type { ContrastChoice, ModeChoice, MotionChoice } from "@/shared/utils/theme/themeSettings";

/** The three appearance choices, with labels that follow the active locale. */
export function useAppearance() {
  const { t } = useI18n();
  const theme = useThemeSettings();
  const settings = computed(() => theme.settings.value);

  const modeOptions = computed<ChoiceOption<ModeChoice>[]>(() => [
    { value: "system", label: t("settings.mode.system"), icon: markRaw(AutoIcon) },
    { value: "light", label: t("settings.mode.light"), icon: markRaw(LightIcon) },
    { value: "dark", label: t("settings.mode.dark"), icon: markRaw(DarkIcon) },
  ]);

  const contrastOptions = computed<ChoiceOption<ContrastChoice>[]>(() => [
    { value: "standard", label: t("settings.contrast.standard") },
    { value: "medium", label: t("settings.contrast.medium") },
    { value: "high", label: t("settings.contrast.high") },
  ]);

  const motionOptions = computed<ChoiceOption<MotionChoice>[]>(() => [
    { value: "system", label: t("settings.motion.system") },
    { value: "reduced", label: t("settings.motion.reduced") },
    { value: "full", label: t("settings.motion.full") },
  ]);

  const modeIcon = computed(
    () =>
      modeOptions.value.find((option) => option.value === settings.value.mode)?.icon ?? AutoIcon,
  );

  return {
    settings,
    modeOptions,
    contrastOptions,
    motionOptions,
    modeIcon,
    setMode: (mode: ModeChoice) => theme.update({ mode }),
    setContrast: (contrast: ContrastChoice) => theme.update({ contrast }),
    setMotion: (motion: MotionChoice) => theme.update({ motion }),
  };
}
