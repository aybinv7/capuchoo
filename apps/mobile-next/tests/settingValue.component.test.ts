import { expect, test, vi } from "vite-plus/test";
import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));

const { default: ValueText } =
  await import("../src/modules/appsettings/components/config/ValueText.vue");

const read = async (value: unknown, follows = false) =>
  (await renderToString(createSSRApp(ValueText, { value, follows } as never)))
    .replace(/<[^>]*>/g, "")
    .trim();

test.each([
  ["", "config.value.empty"],
  ["value", "value"],
  ["wall", "wall"],
  [0, "0"],
  [true, "config.value.on"],
  [false, "config.value.off"],
  [null, "config.value.builtIn"],
])("%j is shown as %s", async (value, words) => {
  expect(await read(value)).toBe(words);
});

test("following the default is said instead of a value", async () => {
  expect(await read(null, true)).toBe("config.value.default");
});
