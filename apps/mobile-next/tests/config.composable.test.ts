import type { SettingChannel } from "@capuchoo/core";
import type { Kysely } from "kysely";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { effectScope, nextTick, shallowRef, type EffectScope } from "vue";
import type { AppSetting } from "../src/domains/appSettings/appSettings.mappers.js";
import { ApiError } from "../src/shared/api/errors.js";
import type { Database } from "../src/shared/database/schema.js";
import type { ValueTarget } from "../src/modules/appsettings/composables/config/useValueEditor.js";
import { migratedDatabase } from "./support/database.js";

const held = vi.hoisted(() => ({ db: null as unknown }));
const api = vi.hoisted(() => ({
  changeValue: vi.fn(),
  create: vi.fn(),
  edit: vi.fn(),
  remove: vi.fn(),
}));
const show = vi.hoisted(() => vi.fn(async () => {}));
const invalidate = vi.hoisted(() => vi.fn(async () => {}));
const syncApp = vi.hoisted(() => vi.fn(async () => {}));

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("@cavulsqa/m3e-vue", () => ({
  useSnackbar: () => ({ show }),
  useHaptics: () => ({ confirm: () => {}, tick: () => {} }),
}));
vi.mock("@/shared/database", () => ({
  get rdb() {
    return held.db;
  },
}));
vi.mock("@/shared/api/appSettings", () => ({ appSettingsApi: api }));
vi.mock("@/shared/composables/api/useApiFailure", () => ({
  useApiFailure: () => ({ describe: (error: Error) => error.message }),
}));
vi.mock("@/shared/query/queryClient", () => ({ queryClient: { invalidateQueries: invalidate } }));
vi.mock("@/shared/session/useSession", () => ({ credentialsOf: () => ({ endpoint: "x" }) }));
vi.mock("@/shared/sync/appSync", () => ({ appSync: { run: syncApp } }));
vi.mock("@/shared/workspace/useWorkspace", () => ({
  useWorkspace: () => ({ app: { value: { id: "app1", accountId: "acc" } } }),
}));
vi.mock("@tanstack/vue-query", async () => {
  const { ref } = await import("vue");
  return {
    useMutation: (options: {
      mutationFn: (input: unknown) => Promise<unknown>;
      onSuccess: () => void;
      onError: (cause: unknown, input: unknown) => void;
      onSettled: (data: unknown, error: unknown, input: unknown) => void;
    }) => {
      const isPending = ref(false);
      return {
        isPending,
        mutateAsync: async (input: unknown) => {
          isPending.value = true;
          try {
            await options.mutationFn(input);
            options.onSuccess();
          } catch (cause) {
            options.onError(cause, input);
            throw cause;
          } finally {
            isPending.value = false;
            options.onSettled(undefined, null, input);
          }
        },
      };
    },
  };
});

const { useValueEditor } =
  await import("../src/modules/appsettings/composables/config/useValueEditor.js");
const { useSettingEdit } =
  await import("../src/modules/appsettings/composables/config/useSettingEdit.js");
const { useNewSetting } =
  await import("../src/modules/appsettings/composables/config/useNewSetting.js");
const { listAppSettings } = await import("../src/domains/appSettings/appSettings.repository.js");

const PROD: SettingChannel = { name: "production", environment: "prod" };
const DEV: SettingChannel = { name: "dev", environment: "dev" };

function setting(change: Partial<AppSetting> = {}): AppSetting {
  return {
    key: "perDay",
    kind: "integer",
    description: "",
    minimum: 1,
    maximum: 50,
    choices: null,
    default: 5,
    channels: {},
    revision: 4,
    updatedAt: "2026-12-24T10:00:00.000Z",
    updatedBy: null,
    ...change,
  };
}
const answer = (change: object = {}) => ({
  key: "perDay",
  kind: "integer",
  description: "",
  minimum: 1,
  maximum: 50,
  choices: null,
  default: 6,
  channels: {},
  revision: 5,
  updated_at: "2026-12-24T11:00:00.000Z",
  updated_by: null,
  ...change,
});
const refusal = (reason: string, details = {}) =>
  new ApiError("in English", 409, reason, "http", null, details);

const target = shallowRef<ValueTarget | null>(null);
const settings = shallowRef<AppSetting[]>([]);
const channels = shallowRef<SettingChannel[]>([]);
let scope: EffectScope;

function inScope<T>(make: () => T): T {
  scope = effectScope();
  const made = scope.run(make);
  if (made === undefined) throw new Error("no composable");
  return made;
}
const editor = () =>
  inScope(() =>
    useValueEditor({ target, settings: () => settings.value, channels: () => channels.value }),
  );

beforeEach(async () => {
  held.db = await migratedDatabase();
  target.value = null;
  settings.value = [setting()];
  channels.value = [PROD, DEV];
});
afterEach(() => {
  scope.stop();
  vi.clearAllMocks();
});

describe("changing a value", () => {
  test("production is typed out first, then the answer is kept and the sheet closes", async () => {
    api.changeValue.mockResolvedValue(answer());
    const sheet = editor();
    target.value = { key: "perDay", channel: null };
    await nextTick();
    expect(sheet.draft.value).toBe("5");
    expect(sheet.ready.value).toBe(false);

    sheet.draft.value = "6";
    await nextTick();
    expect(sheet.phrase.value).toBe("production");
    expect(sheet.ready.value).toBe(false);
    await sheet.save();
    expect(api.changeValue).not.toHaveBeenCalled();

    sheet.typed.value = "production ";
    expect(sheet.ready.value).toBe(true);
    await sheet.save();
    expect(api.changeValue).toHaveBeenCalledWith({ endpoint: "x" }, "app1", "perDay", {
      channel: null,
      value: 6,
      revision: 4,
      confirm: "production",
    });
    expect(target.value).toBeNull();
    const rows = await listAppSettings(held.db as Kysely<Database>, "acc", "app1");
    expect(rows).toMatchObject([{ default: 6, revision: 5 }]);
    expect(invalidate).toHaveBeenCalledOnce();
  });

  test("a switch flipped in the list arrives flipped", async () => {
    settings.value = [setting({ kind: "boolean", minimum: null, maximum: null, default: false })];
    const sheet = editor();
    target.value = { key: "perDay", channel: null, start: "true" };
    await nextTick();
    expect(sheet.preview.value).toMatchObject({ same: false, phrase: "production" });
  });

  test("a channel goes back to the default", async () => {
    settings.value = [setting({ channels: { dev: 9 } })];
    api.changeValue.mockResolvedValue(answer());
    const sheet = editor();
    target.value = { key: "perDay", channel: "dev" };
    await nextTick();
    expect(sheet.draft.value).toBe("9");
    sheet.follows.value = true;
    await nextTick();
    expect(sheet.phrase.value).toBeNull();
    await sheet.save();
    expect(api.changeValue.mock.calls[0]?.[3]).toEqual({
      channel: "dev",
      value: null,
      revision: 4,
      confirm: null,
    });
  });

  test("somebody else's change is shown under what was typed, and the next save is made from it", async () => {
    api.changeValue.mockRejectedValueOnce(refusal("setting_changed"));
    channels.value = [DEV];
    const sheet = editor();
    target.value = { key: "perDay", channel: null };
    await nextTick();
    sheet.draft.value = "6";
    await nextTick();
    await sheet.save();
    expect(sheet.message.value).toBe("config.refused.changed");
    expect(target.value).not.toBeNull();
    expect(invalidate).toHaveBeenCalledOnce();

    settings.value = [setting({ default: 30, revision: 7 })];
    await nextTick();
    expect(sheet.draft.value).toBe("6");
    expect(sheet.message.value).toBe("config.refused.changed");
    expect(sheet.preview.value?.effects).toMatchObject([{ from: 30, to: 6 }]);

    api.changeValue.mockResolvedValueOnce(answer({ revision: 8 }));
    await sheet.save();
    expect(api.changeValue.mock.calls[1]?.[3]).toMatchObject({ revision: 7, value: 6 });
  });

  test("a production channel this phone does not know yet still asks for the server's words", async () => {
    api.changeValue.mockRejectedValueOnce(refusal("confirm_production", { confirm: "live" }));
    channels.value = [DEV];
    const sheet = editor();
    target.value = { key: "perDay", channel: null };
    await nextTick();
    sheet.draft.value = "6";
    await nextTick();
    await sheet.save();
    await nextTick();
    expect(sheet.phrase.value).toBe("live");
    expect(sheet.ready.value).toBe(false);
    expect(syncApp).toHaveBeenCalledWith("acc", "app1");

    sheet.typed.value = "live";
    api.changeValue.mockResolvedValueOnce(answer());
    await sheet.save();
    expect(api.changeValue.mock.calls[1]?.[3]).toMatchObject({ confirm: "live" });
  });
});

describe("a setting's definition", () => {
  test("a new one is sent with only what its kind has", async () => {
    api.create.mockResolvedValue(answer());
    const form = inScope(() =>
      useNewSetting({ taken: () => ["look"], channels: () => channels.value }),
    );
    expect(form.dirty.value).toBe(false);
    form.draft.value = {
      ...form.draft.value,
      key: "perDay",
      kind: "integer",
      minimum: "1",
      choices: ["left over"],
      value: "3",
    };
    await nextTick();
    expect(form.ready.value).toBe(false);
    form.typed.value = "production";
    expect(await form.save()).toBe(true);
    expect(api.create.mock.calls[0]?.[2]).toEqual({
      key: "perDay",
      kind: "integer",
      description: "",
      minimum: 1,
      maximum: null,
      choices: null,
      value: 3,
      confirm: "production",
    });
  });

  test("an edit sends only what was edited, over whatever the server has by then", async () => {
    api.edit.mockResolvedValue(answer());
    const current = shallowRef(setting({ description: "Old" }));
    const form = inScope(() => useSettingEdit(() => current.value));
    expect(form.ready.value).toBe(false);
    form.draft.value = { ...form.draft.value, maximum: "60" };
    current.value = setting({ description: "Theirs", revision: 9 });
    await nextTick();
    expect(form.draft.value).toMatchObject({ description: "Theirs", maximum: "60" });
    expect(await form.save()).toBe(true);
    expect(api.edit.mock.calls[0]?.[3]).toEqual({ maximum: 60, revision: 9 });
  });

  test("a limit that shuts out a saved value is stopped before it is sent", async () => {
    const form = inScope(() => useSettingEdit(() => setting({ channels: { production: 40 } })));
    form.draft.value = { ...form.draft.value, maximum: "30" };
    await nextTick();
    expect(form.misfit.value).toEqual({ channel: "production", value: 40 });
    expect(await form.save()).toBe(false);
    expect(api.edit).not.toHaveBeenCalled();
  });
});
