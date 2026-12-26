// @vitest-environment happy-dom
import { afterEach, expect, test, vi } from "vite-plus/test";
import { createApp, h, nextTick, shallowRef, type App } from "vue";
import { createI18n } from "vue-i18n";
import en from "../src/locales/en.json";
import type { Bundle, Channel, NativeBuild } from "../src/domains/catalog/catalog.repository.js";
import type { PromotionRoute } from "../src/modules/releases/utils/promotion.js";

const run = vi.hoisted(() => vi.fn<() => Promise<{ done: boolean }>>(async () => ({ done: true })));

vi.mock("@/shared/workspace/useWorkspace", () => ({
  useWorkspace: () => ({ app: { value: { prodRole: "admin", sharedBuildsFrom: 100 } } }),
}));
vi.mock("@/shared/access/useAccess", () => ({ useAccess: () => ({ role: { value: "admin" } }) }));
vi.mock("@/shared/api/catalog", () => ({ catalogApi: {} }));
vi.mock("../src/modules/releases/composables/useChannelChange", async () => {
  const { ref: reference } = await import("vue");
  return { useChannelChange: () => ({ busy: reference(null), run }) };
});

const { default: PromoteSheet } =
  await import("../src/modules/releases/components/PromoteSheet.vue");
const native = {
  id: "n120",
  app_id: "app",
  version_name: "1.2.0",
  version_code: 120,
  flavour: "dev",
};
const bundle = { id: "b1", app_id: "app", version_name: "1.2.1", flavour: "dev" };
const channel = { app_id: "app", kind: "release", android_enabled: 1, paused: 0 };
const route = {
  source: {
    channel: {
      ...channel,
      id: "c1",
      name: "staging",
      environment: "staging",
      current_native_id: "n120",
      current_bundle_id: "b1",
    } as Channel,
    native: native as NativeBuild,
    bundle: bundle as Bundle,
  },
  target: {
    channel: {
      ...channel,
      id: "c2",
      name: "production",
      environment: "prod",
      current_native_id: null,
      current_bundle_id: null,
      devices: 3,
    } as Channel,
    native: null,
    bundle: null,
  },
} satisfies PromotionRoute;

let app: App;
afterEach(() => app.unmount());

test("the sheet says what moves, to whom, and waits for the channel's name", async () => {
  const promoting = shallowRef<PromotionRoute | null>(null);
  app = createApp({
    render: () =>
      h(PromoteSheet, {
        route: promoting.value,
        "onUpdate:route": (next: PromotionRoute | null) => (promoting.value = next),
      }),
  });
  app.use(createI18n({ legacy: false, locale: "en", messages: { en } }));
  app.mount(document.body.appendChild(document.createElement("div")));
  promoting.value = route;
  await nextTick();
  await nextTick();

  const text = () => document.body.textContent?.replace(/\s+/g, " ") ?? "";
  expect(text()).toContain("Promote to production");
  expect(text()).toContain("Nothing is built again");
  expect(text()).toContain("1.2.0 (120)");
  expect(text()).toContain("1.2.1");
  expect(text()).toContain("3 phones follow production.");
  const button = [...document.querySelectorAll("button")].find((element) =>
    element.textContent?.includes("Promote to production"),
  )!;
  expect(button.disabled).toBe(true);

  const field = document.querySelector<HTMLInputElement>("input:not([type=checkbox])")!;
  field.value = "production";
  field.dispatchEvent(new Event("input"));
  await nextTick();
  expect(button.disabled).toBe(false);
  button.click();
  await vi.waitFor(() => expect(promoting.value).toBeNull());
  expect(run).toHaveBeenCalledTimes(1);
});
