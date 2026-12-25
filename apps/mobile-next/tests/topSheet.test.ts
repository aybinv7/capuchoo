// @vitest-environment happy-dom
import { createM3e } from "@cavulsqa/m3e-vue";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { createApp, h, nextTick, ref, type App as VueApp } from "vue";
import { createI18n } from "vue-i18n";
import type { App } from "../src/domains/accounts/accounts.repository.js";
import AppGrid from "../src/shell/components/AppGrid.vue";
import TopSheet from "../src/shell/components/TopSheet.vue";

const mounted: VueApp[] = [];

function mount(render: () => ReturnType<typeof h>) {
  const m3e = createM3e();
  const app = createApp({ render });
  app.use(m3e);
  app.use(createI18n({ legacy: false, locale: "en", missingWarn: false, fallbackWarn: false }));
  app.mount(document.body.appendChild(document.createElement("div")));
  mounted.push(app);
  return m3e;
}

afterEach(() => {
  for (const app of mounted.splice(0)) app.unmount();
  document.body.innerHTML = "";
});

function openSheet() {
  const open = ref(true);
  const m3e = mount(() =>
    h(
      TopSheet,
      {
        open: open.value,
        "onUpdate:open": (value: boolean) => (open.value = value),
        label: "Apps",
      },
      () => "body",
    ),
  );
  return { open, m3e };
}

function drag(from: number, to: number, elapsed: number) {
  const grip = document.querySelector<HTMLElement>(".top-sheet__grip")!;
  grip.setPointerCapture = vi.fn();
  Object.defineProperty(document.querySelector(".top-sheet"), "offsetHeight", {
    configurable: true,
    value: 600,
  });
  const send = (type: string, clientY: number, timeStamp: number) => {
    const event = new Event(type, { bubbles: true });
    for (const [key, value] of Object.entries({ clientY, timeStamp, pointerId: 1, button: 0 }))
      Object.defineProperty(event, key, { value });
    grip.dispatchEvent(event);
  };
  send("pointerdown", from, 0);
  send("pointermove", to, elapsed);
  const offset = document
    .querySelector<HTMLElement>(".top-sheet")!
    .style.getPropertyValue("--top-sheet-drag");
  send("pointerup", to, elapsed);
  return offset;
}

describe("TopSheet", () => {
  test("is a labelled modal that its scrim closes", async () => {
    const { open } = openSheet();
    const panel = document.querySelector("[role=dialog]")!;
    expect(panel.getAttribute("aria-label")).toBe("Apps");
    expect(panel.getAttribute("aria-modal")).toBe("true");

    document.querySelector<HTMLElement>(".top-sheet-layer__scrim")!.click();
    await nextTick();
    expect(open.value).toBe(false);
  });

  test("Android back closes it before anything under it", async () => {
    const { open, m3e } = openSheet();
    expect(m3e.config.overlays.closeTop()).toBe(true);
    await nextTick();
    expect(open.value).toBe(false);
    expect(m3e.config.overlays.closeTop()).toBe(false);
  });

  test("a flick up closes it, a slow nudge settles back", () => {
    const { open } = openSheet();
    expect(drag(500, 480, 400)).toBe("-20px");
    expect(open.value).toBe(true);
    expect(
      document.querySelector<HTMLElement>(".top-sheet")!.style.getPropertyValue("--top-sheet-drag"),
    ).toBe("");

    drag(500, 440, 60);
    expect(open.value).toBe(false);
  });

  test("it never follows a finger down, away from the edge it hangs from", () => {
    openSheet();
    expect(drag(500, 620, 100)).toBe("0px");
  });
});

describe("AppGrid", () => {
  test("marks the app in context and reports the one chosen", () => {
    const app = (id: string) => ({ id, name: id, bundle_id: `com.${id}`, icon_url: null }) as App;
    const choose = vi.fn();
    mount(() =>
      h(AppGrid, { apps: [app("one"), app("two")], selectedId: "two", onChoose: choose }),
    );

    const current = document.querySelectorAll('[aria-current="true"]');
    expect([...current].map((node) => node.textContent?.trim())).toEqual(["Ttwo"]);
    document.querySelector<HTMLElement>(".app-grid__app")!.click();
    expect(choose).toHaveBeenCalledWith("one");
  });
});
