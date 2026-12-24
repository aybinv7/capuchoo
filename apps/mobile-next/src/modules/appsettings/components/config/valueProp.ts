import type { SettingValue } from "@capuchoo/core";
import type { PropType } from "vue";

/**
 * A prop that takes any setting value as it is. Declared by type alone, Vue would list Boolean among
 * its types and turn an empty text into `true`.
 */
export const valueProp = {
  type: null as unknown as PropType<SettingValue | null>,
  required: true,
} as const;
