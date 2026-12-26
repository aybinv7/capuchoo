import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { effectScope, type EffectScope } from "vue";
import type {
  Bundle,
  Channel,
  NativeBuild,
  ServedChannel,
} from "../src/domains/catalog/catalog.repository.js";

const point = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<unknown>>());
const apply = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<void>>(async () => {}));
const show = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<void>>(async () => {}));
const confirm = vi.hoisted(() =>
  vi.fn<(options: { text: string }) => Promise<boolean>>(async () => true),
);
const invalidate = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<void>>(async () => {}));
const held = vi.hoisted(() => ({
  role: "admin",
  app: { id: "app", accountId: "acc", prodRole: "admin", sharedBuildsFrom: 100 as number | null },
}));

vi.mock("vue-i18n", async () => {
  const { ref } = await import("vue");
  const t = (key: string, params?: Record<string, unknown>) =>
    params ? `${key} ${Object.values(params).join(" ")}` : key;
  return { useI18n: () => ({ t, locale: ref("en") }) };
});
vi.mock("@cavulsqa/m3e-vue", () => ({
  useSnackbar: () => ({ show }),
  useDialog: () => ({ confirm }),
  useHaptics: () => ({ confirm: () => {} }),
}));
vi.mock("@/shared/database", () => ({ rdb: {} }));
vi.mock("@/domains/catalog/catalog.repository", () => ({ applyChannelPointers: apply }));
vi.mock("@/shared/api/catalog", () => ({ catalogApi: { point } }));
vi.mock("@/shared/access/useAccess", () => ({
  useAccess: () => ({ role: { value: held.role } }),
}));
vi.mock("@/shared/composables/api/useApiFailure", () => ({
  useApiFailure: () => ({ describe: (error: Error) => error.message }),
}));
vi.mock("@/shared/query/queryClient", () => ({ queryClient: { invalidateQueries: invalidate } }));
vi.mock("@/shared/session/useSession", () => ({ credentialsOf: () => ({ endpoint: "x" }) }));
vi.mock("@/shared/sync/appSync", () => ({ appSync: { key: (...ids: string[]) => ids } }));
vi.mock("@/shared/workspace/useWorkspace", () => ({
  useWorkspace: () => ({ app: { value: held.app } }),
}));
vi.mock("@tanstack/vue-query", async () => {
  const { ref } = await import("vue");
  return {
    useMutation: (options: {
      mutationFn: (input: unknown) => Promise<unknown>;
      onSuccess: () => void;
      onSettled: (data: unknown, error: unknown, input: unknown) => void;
    }) => {
      const isPending = ref(false);
      const variables = ref<unknown>();
      return {
        isPending,
        variables,
        mutateAsync: async (input: unknown) => {
          variables.value = input;
          isPending.value = true;
          try {
            await options.mutationFn(input);
            options.onSuccess();
          } finally {
            isPending.value = false;
            options.onSettled(undefined, null, input);
          }
        },
      };
    },
  };
});

const { useDelivery } = await import("../src/modules/releases/composables/useDelivery.js");
const { usePromotion } = await import("../src/modules/releases/composables/usePromotion.js");

const build = (code: number, flavour = "dev") =>
  ({
    id: `n${code}`,
    app_id: "app",
    version_name: `1.${code}`,
    version_code: code,
    flavour,
    signing_cert_sha256: "cert",
  }) as NativeBuild;
const patch = (version: string) =>
  ({
    id: `b${version}`,
    app_id: "app",
    version_name: version,
    flavour: "dev",
    min_native_version: 120,
  }) as Bundle;
const channel = (
  name: string,
  environment: Channel["environment"],
  native: NativeBuild | null,
  bundle: Bundle | null = null,
  paused = 0,
): ServedChannel => ({
  channel: {
    id: `c-${name}`,
    app_id: "app",
    name,
    environment,
    kind: "release",
    android_enabled: 1,
    paused,
    current_native_id: native?.id ?? null,
    current_bundle_id: bundle?.id ?? null,
  } as Channel,
  native,
  bundle,
});

let scope: EffectScope;
function inScope<T>(make: () => T): T {
  scope = effectScope();
  const made = scope.run(make);
  if (made === undefined) throw new Error("no composable");
  return made;
}

beforeEach(() => {
  held.role = "admin";
  held.app.sharedBuildsFrom = 100;
  point.mockReset().mockResolvedValue({ id: "c-prod", paused: false });
  vi.clearAllMocks();
});
afterEach(() => scope.stop());

describe("what the confirmation says", () => {
  const said = () => confirm.mock.calls[0]?.[0].text ?? "";

  test("rolling a native build back says who keeps the newer one", async () => {
    const { deliver } = inScope(() => useDelivery());
    await deliver(channel("dev", "dev", build(120)), { kind: "native", row: build(110) }, true);
    expect(said()).toContain("delivery.reach.nativeRollback");
    expect(said()).not.toContain("delivery.deliver.text");
    expect(point).toHaveBeenCalledWith(expect.anything(), "c-dev", {
      native_id: "n110",
      rollback: true,
    });
  });

  test("delivering to a paused channel says that nobody receives it yet", async () => {
    const { deliver } = inScope(() => useDelivery());
    const paused = channel("dev", "dev", build(120), null, 1);
    await deliver(paused, { kind: "native", row: build(121) });
    expect(said()).toBe("delivery.reach.paused 1.121 (121) dev");
  });

  test("without shared builds another flavour is refused before anything is sent", async () => {
    held.app.sharedBuildsFrom = null;
    const { deliver } = inScope(() => useDelivery());
    const sent = await deliver(channel("prod", "prod", null), { kind: "native", row: build(120) });
    expect(sent).toBe(false);
    expect(confirm).not.toHaveBeenCalled();
    expect(show).toHaveBeenCalledWith({ message: "delivery.blocked.flavour prod" });
  });
});

describe("promoting", () => {
  const source = channel("staging", "staging", build(120), patch("2.0.0"));
  const start = (target: ServedChannel, from: ServedChannel = source) => {
    const promotion = inScope(() => usePromotion());
    promotion.start({ source: from, target });
    return promotion;
  };

  test("production waits for its name, then both builds go in one call", async () => {
    const promotion = start(channel("prod", "prod", build(110)));
    expect(promotion.phrase.value).toBe("prod");
    expect(promotion.ready.value).toBe(false);
    expect(await promotion.submit()).toBeNull();
    expect(point).not.toHaveBeenCalled();

    promotion.typed.value = " prod ";
    expect(promotion.ready.value).toBe(true);
    expect(await promotion.submit()).toBe("promote.done 1.120 (120) and 2.0.0 prod");
    expect(point).toHaveBeenCalledTimes(1);
    expect(point).toHaveBeenCalledWith(expect.anything(), "c-prod", {
      native_id: "n120",
      bundle_id: "b2.0.0",
      reason: "Promoted from staging",
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["acc", "app"] });
  });

  test("it goes once, and starting again forgets what was typed and left out", async () => {
    const promotion = start(channel("prod", "prod", build(110)));
    promotion.pick("bundle", false);
    promotion.typed.value = "prod";
    await promotion.submit();
    expect(promotion.ready.value).toBe(false);
    expect(await promotion.submit()).toBeNull();
    expect(point).toHaveBeenCalledTimes(1);

    promotion.start({ source, target: channel("prod", "prod", null) });
    expect(promotion.typed.value).toBe("");
    expect(promotion.moves.value.every((move) => move.picked)).toBe(true);
  });

  test("a refusal from the server stays in the sheet, and it can be tried again", async () => {
    const promotion = start(channel("prod", "prod", null));
    promotion.typed.value = "prod";
    point.mockRejectedValueOnce(new Error("refused"));
    expect(await promotion.submit()).toBeNull();
    expect(promotion.problem.value).toBe("refused");
    expect(promotion.ready.value).toBe(true);
    expect(show).not.toHaveBeenCalled();
  });

  test("a build that may not go says why, and the other can go without it", () => {
    const other = { ...build(110), signing_cert_sha256: "store" };
    const gateless = { ...source, bundle: { ...patch("2.0.0"), min_native_version: null } };
    const promotion = start(channel("prod", "prod", other), gateless);
    promotion.typed.value = "prod";
    expect(promotion.moves.value.map((move) => move.refusal)).toEqual([
      "delivery.blocked.signer prod",
      null,
    ]);
    expect(promotion.ready.value).toBe(false);
    promotion.pick("native", false);
    expect(promotion.ready.value).toBe(true);
  });

  test("a role too weak for production is told so, and is not asked for the name", () => {
    held.role = "developer";
    const promotion = start(channel("prod", "prod", null));
    expect(promotion.accessRefusal.value).toBe("delivery.blocked.prodRole");
    expect(promotion.phrase.value).toBeNull();
    expect(promotion.ready.value).toBe(false);
  });

  test("promoting onto a paused channel says that nobody receives it yet", () => {
    const promotion = start(channel("staging", "staging", null, null, 1));
    expect(promotion.reach.value).toEqual(["delivery.reach.paused staging"]);
  });
});
