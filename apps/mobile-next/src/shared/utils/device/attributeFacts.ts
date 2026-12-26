import type { Fact } from "@/shared/components/layout/FactList.vue";

/** What an app attached to a phone, as labelled values under the app's own keys. */
export function attributeFacts(attributes: readonly [key: string, value: unknown][]): Fact[] {
  return attributes.map(([key, value]) => ({
    key: `attribute:${key}`,
    title: key,
    value: typeof value === "string" ? value : JSON.stringify(value),
  }));
}
