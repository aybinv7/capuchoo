import { LOCALES, setLocale, type AppLocale } from "@/plugins/i18n.plugin";

/** Language as an action sheet: three options do not earn a screen of their own. */
export function useLanguagePicker() {
  const { t, locale } = useI18n();
  const actionSheet = useActionSheet();

  const current = computed(() => t(`settings.languages.${locale.value}`));

  async function choose(): Promise<void> {
    const choice = await actionSheet.open({
      title: t("settings.language"),
      groups: [
        {
          items: LOCALES.map((code) => ({
            id: code,
            label: t(`settings.languages.${code}`),
            selected: locale.value === code,
          })),
        },
      ],
    });
    if (choice) setLocale(choice as AppLocale);
  }

  return { current, choose };
}
