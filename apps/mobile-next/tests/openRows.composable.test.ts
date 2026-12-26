import { expect, test } from "vite-plus/test";
import { effectScope, nextTick, ref } from "vue";
import { useOpenRows } from "../src/modules/releases/composables/useOpenRows.js";

test("a row opens by itself once, and stays closed after the reader closes it", async () => {
  const failed = ref(["a"]);
  const scope = effectScope();
  const { open, toggle } = scope.run(() => useOpenRows(() => [...failed.value]))!;
  expect([...open.value]).toEqual(["a"]);

  toggle("a");
  failed.value = ["a", "b"];
  await nextTick();
  expect([...open.value]).toEqual(["b"]);

  toggle("a");
  expect(open.value).toEqual(new Set(["a", "b"]));
  scope.stop();
});
