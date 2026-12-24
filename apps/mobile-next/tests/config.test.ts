import type { SettingChannel, SettingShape } from "@capuchoo/core";
import { describe, expect, test } from "vite-plus/test";
import { deleteAccount } from "../src/domains/accounts/accounts.repository.js";
import {
  toChangeRow,
  toSettingRow,
  type AppSetting,
  type SettingChange,
} from "../src/domains/appSettings/appSettings.mappers.js";
import {
  listAppSettings,
  listSettingChanges,
  removeAppSetting,
  saveAppSettings,
  saveSettingChanges,
  upsertAppSetting,
} from "../src/domains/appSettings/appSettings.repository.js";
import type { ServerSetting, ServerSettingChange } from "../src/shared/api/appSettings.js";
import { deliverBlock } from "../src/shared/access/deliverBlock.js";
import { ApiError } from "../src/shared/api/errors.js";
import { changeLine } from "../src/modules/appsettings/utils/config/changeLine.js";
import {
  definitionOf,
  editedFields,
  firstMisfit,
  keyProblem,
  newDefinition,
  rebased,
  shapeOf,
  shapeProblem,
} from "../src/modules/appsettings/utils/config/definitionDraft.js";
import {
  keyboardFor,
  sliderOf,
  stepped,
} from "../src/modules/appsettings/utils/config/numberDraft.js";
import { settingRefusal } from "../src/modules/appsettings/utils/config/refusal.js";
import { shapeWords } from "../src/modules/appsettings/utils/config/shapeWords.js";
import {
  previewChange,
  reachesProduction,
} from "../src/modules/appsettings/utils/config/valueChange.js";
import { draftOf, readDraft } from "../src/modules/appsettings/utils/config/valueDraft.js";
import { migratedDatabase } from "./support/database.js";

const AT = "2026-12-24T10:00:00.000Z";
const LATER = "2026-12-24T11:00:00.000Z";
const ACCOUNT = "https://one.test#u1";
const APP = "app1";

const shape = (change: Partial<SettingShape>): SettingShape => ({
  kind: "text",
  minimum: null,
  maximum: null,
  choices: null,
  ...change,
});
const perDay = shape({ kind: "integer", minimum: 1, maximum: 50 });

function served(key: string, change: Partial<ServerSetting> = {}): ServerSetting {
  return {
    ...perDay,
    key,
    description: "How many a day",
    default: 5,
    channels: {},
    revision: 1,
    updated_at: AT,
    updated_by: "a@one.test",
    ...change,
  };
}

function setting(change: Partial<AppSetting> = {}): AppSetting {
  return {
    ...perDay,
    key: "momentsPerDay",
    description: "How many a day",
    default: 5,
    channels: {},
    revision: 1,
    updatedAt: AT,
    updatedBy: null,
    ...change,
  };
}

const channels: SettingChannel[] = [
  { name: "production", environment: "prod" },
  { name: "staging", environment: "staging" },
  { name: "dev", environment: "dev" },
];

describe("settings on the phone", () => {
  test("every kind of value comes back as what it was", async () => {
    const db = await migratedDatabase();
    const values = [
      served("flag", { ...shape({ kind: "boolean" }), default: false, channels: { dev: true } }),
      served("look", {
        ...shape({ kind: "choice", choices: ["wall", "gallery"] }),
        default: "wall",
      }),
      served("text", { ...shape({}), default: "" }),
      served("zero", { default: 0, channels: { dev: 0 } }),
    ];
    await saveAppSettings(
      db,
      ACCOUNT,
      APP,
      values.map((value) => toSettingRow(ACCOUNT, APP, value)),
    );
    const rows = await listAppSettings(db, ACCOUNT, APP);
    expect(rows.map((row) => [row.key, row.default, row.channels, row.choices])).toEqual([
      ["flag", false, { dev: true }, null],
      ["look", "wall", {}, ["wall", "gallery"]],
      ["text", "", {}, null],
      ["zero", 0, { dev: 0 }, null],
    ]);
  });

  test("a sync drops what was deleted elsewhere and leaves other apps alone", async () => {
    const db = await migratedDatabase();
    const row = (key: string, app = APP) => toSettingRow(ACCOUNT, app, served(key));
    await saveAppSettings(db, ACCOUNT, APP, [row("a"), row("b")]);
    await saveAppSettings(db, ACCOUNT, "app2", [row("a", "app2")]);
    await saveAppSettings(db, ACCOUNT, APP, [row("b")]);
    expect((await listAppSettings(db, ACCOUNT, APP)).map((one) => one.key)).toEqual(["b"]);
    expect(await listAppSettings(db, ACCOUNT, "app2")).toHaveLength(1);
  });

  test("an answer that arrives late does not cover a newer one", async () => {
    const db = await migratedDatabase();
    const row = (change: Partial<ServerSetting>) => toSettingRow(ACCOUNT, APP, served("a", change));
    await upsertAppSetting(db, row({ default: 7, revision: 3, updated_at: LATER }));
    await upsertAppSetting(db, row({ default: 6, revision: 2 }));
    expect(await listAppSettings(db, ACCOUNT, APP)).toMatchObject([{ default: 7, revision: 3 }]);
  });

  test("a row whose value cannot be read is left out rather than guessed", async () => {
    const db = await migratedDatabase();
    const row = toSettingRow(ACCOUNT, APP, served("a"));
    await saveAppSettings(db, ACCOUNT, APP, [{ ...row, default_value: "{" }]);
    expect(await listAppSettings(db, ACCOUNT, APP)).toEqual([]);
  });

  test("history is newest first, and goes with its setting and its account", async () => {
    const db = await migratedDatabase();
    const change = (id: string, at: string): ServerSettingChange => ({
      id,
      action: "setting.value",
      details: { on: "default", from: 5, to: 6 },
      by: null,
      with_key: true,
      at,
    });
    const save = (key: string) =>
      saveSettingChanges(
        db,
        ACCOUNT,
        APP,
        key,
        [change(`${key}1`, AT), change(`${key}2`, LATER)].map((row) =>
          toChangeRow(ACCOUNT, APP, key, row),
        ),
      );
    await save("a");
    await save("b");
    await save("b");
    const rows = await listSettingChanges(db, ACCOUNT, APP, "a");
    expect(rows.map((row) => row.id)).toEqual(["a2", "a1"]);
    expect(rows[0]).toMatchObject({ withKey: true, details: { from: 5, to: 6 } });

    await removeAppSetting(db, ACCOUNT, APP, "a");
    expect(await listSettingChanges(db, ACCOUNT, APP, "a")).toEqual([]);
    expect(await listSettingChanges(db, ACCOUNT, APP, "b")).toHaveLength(2);

    await saveAppSettings(db, ACCOUNT, APP, [toSettingRow(ACCOUNT, APP, served("b"))]);
    await deleteAccount(db, ACCOUNT);
    expect(await listAppSettings(db, ACCOUNT, APP)).toEqual([]);
    expect(await listSettingChanges(db, ACCOUNT, APP, "b")).toEqual([]);
  });
});

describe("a value being changed", () => {
  test("reads back what each kind was", () => {
    expect(readDraft(shape({ kind: "boolean" }), draftOf(false)).value).toBe(false);
    expect(readDraft(perDay, draftOf(3)).value).toBe(3);
    expect(readDraft(shape({}), draftOf("")).value).toBe("");
    expect(readDraft(shape({ kind: "choice", choices: ["a", "b"] }), "b").value).toBe("b");
  });

  test.each([
    [perDay, "", "config.problem.number"],
    [perDay, "3.5", "config.problem.number"],
    [perDay, "1e1", "config.problem.number"],
    [perDay, "0", "config.problem.least"],
    [perDay, "51", "config.problem.most"],
    [shape({ kind: "boolean" }), "", "config.problem.switch"],
    [shape({ kind: "choice", choices: ["a", "b"] }), "c", "config.problem.choice"],
    [shape({}), "x".repeat(2001), "config.problem.long"],
  ])("%j refuses %j", (of, draft, key) => {
    expect(readDraft(of, draft)).toMatchObject({ value: null, problem: { key } });
  });

  test("a number steps within its limits and slides only over a short range", () => {
    expect(stepped(perDay, "5", 1)).toBe("6");
    expect(stepped(perDay, "50", 1)).toBeNull();
    expect(stepped(perDay, "90", -1)).toBe("50");
    expect(stepped(perDay, "", 1)).toBe("1");
    expect(sliderOf(perDay, "7")).toEqual({ min: 1, max: 50, value: 7 });
    expect(sliderOf({ minimum: 0, maximum: 5000 }, "7")).toBeNull();
    expect(sliderOf({ minimum: 0, maximum: null }, "7")).toBeNull();
    expect([keyboardFor(0), keyboardFor(-1), keyboardFor(null)]).toEqual([
      "numeric",
      "text",
      "text",
    ]);
  });
});

describe("what a change would do", () => {
  test("a new default reaches every channel without its own value", () => {
    const before = setting({ channels: { production: 9 } });
    expect(previewChange(channels, before, { channel: null, value: 6 })).toMatchObject({
      effects: [
        { channel: "staging", from: 5, to: 6 },
        { channel: "dev", from: 5, to: 6 },
      ],
      phrase: null,
      kept: ["production"],
      same: false,
    });
  });

  test("production asks for its name, and clearing a value counts too", () => {
    expect(previewChange(channels, setting(), { channel: null, value: 6 }).phrase).toBe(
      "production",
    );
    const own = setting({ channels: { production: 9 } });
    expect(previewChange(channels, own, { channel: "production", value: null })).toMatchObject({
      effects: [{ channel: "production", from: 9, to: 5 }],
      phrase: "production",
    });
  });

  test("a value of its own that equals the default changes no phone but is worth saving", () => {
    expect(previewChange(channels, setting(), { channel: "dev", value: 5 })).toMatchObject({
      effects: [],
      phrase: null,
      same: false,
    });
    const own = setting({ channels: { dev: 5 } });
    expect(previewChange(channels, own, { channel: "dev", value: 5 }).same).toBe(true);
    expect(previewChange(channels, setting(), { channel: "dev", value: null }).same).toBe(true);
  });

  test("who may change it depends on whether production is reached", () => {
    const own = setting({ channels: { production: 9 } });
    expect(reachesProduction(channels, setting(), null)).toBe(true);
    expect(reachesProduction(channels, own, null)).toBe(false);
    expect(reachesProduction(channels, own, "production")).toBe(true);
    expect(reachesProduction(channels, own, "dev")).toBe(false);
    expect(deliverBlock("viewer", "admin", false)).toBe("role");
    expect(deliverBlock("developer", "admin", false)).toBeNull();
    expect(deliverBlock("developer", "admin", true)).toBe("prodRole");
    expect(deliverBlock("developer", "developer", true)).toBeNull();
  });
});

describe("a setting being defined", () => {
  const number = { ...newDefinition(), kind: "integer" as const };
  const choice = { ...newDefinition(), kind: "choice" as const };

  test("keeps only what belongs to its kind", () => {
    const draft = { ...newDefinition(), minimum: "1", choices: ["a"] };
    expect(shapeOf(draft)).toEqual(shape({ kind: "boolean" }));
    expect(shapeOf({ ...number, minimum: "1", maximum: " 50 " })).toEqual(perDay);
  });

  test("says what is wrong with it", () => {
    expect(shapeProblem({ ...number, minimum: "one" })?.key).toBe("config.problem.limit");
    expect(shapeProblem({ ...number, minimum: "9", maximum: "1" })?.key).toBe(
      "config.problem.crossed",
    );
    expect(shapeProblem({ ...choice, choices: ["a"] })?.key).toBe("config.problem.fewChoices");
    expect(shapeProblem({ ...choice, choices: ["a", "a"] })?.key).toBe("config.problem.badChoice");
    expect(shapeProblem({ ...choice, choices: ["a", "b"] })).toBeNull();
    expect(keyProblem("2fast", [])?.key).toBe("config.problem.key");
    expect(keyProblem("look", ["look"])?.key).toBe("config.problem.taken");
    expect(keyProblem("look", [])).toBeNull();
  });

  test("names the saved value a tighter limit would shut out", () => {
    const current = setting({ channels: { production: 40 } });
    expect(firstMisfit(current, { ...perDay, maximum: 30 })).toEqual({
      channel: "production",
      value: 40,
    });
    expect(firstMisfit(current, { ...perDay, minimum: 6 })).toEqual({ channel: null, value: 5 });
    expect(firstMisfit(current, perDay)).toBeNull();
  });

  test("keeps the person's edits over somebody else's, and takes in the rest", () => {
    const base = definitionOf(setting());
    const mine = { ...base, maximum: "60" };
    const theirs = definitionOf(setting({ description: "Reworded", maximum: 40 }));
    const merged = rebased(mine, base, theirs);
    expect(merged).toMatchObject({ description: "Reworded", maximum: "60" });
    expect(editedFields(merged, theirs)).toEqual(["maximum"]);
  });

  test("reads as a person would say it", () => {
    expect(shapeWords(perDay)).toEqual({
      key: "config.shape.between",
      params: { minimum: 1, maximum: 50 },
    });
    expect(shapeWords(shape({ kind: "integer", minimum: 0 })).key).toBe("config.shape.least");
    expect(shapeWords(shape({ kind: "boolean" })).key).toBe("config.shape.boolean");
  });
});

describe("a refusal", () => {
  const refused = (reason: string, details = {}) =>
    settingRefusal(new ApiError("no", 409, reason, "http", null, details));

  test("is told apart by what there is to do about it", () => {
    expect(refused("setting_changed")).toEqual({ kind: "changed" });
    expect(refused("confirm_production", { confirm: "live" })).toEqual({
      kind: "confirm",
      phrase: "live",
    });
    expect(refused("confirm_production").kind).toBe("other");
    expect(refused("value_does_not_fit").kind).toBe("misfit");
    expect(refused("setting_exists").kind).toBe("exists");
    expect(settingRefusal(new ApiError("no", 403, "forbidden")).kind).toBe("other");
    expect(settingRefusal(new Error("offline")).kind).toBe("other");
  });
});

describe("a line of history", () => {
  const entry = (action: string, details: Record<string, unknown> = {}): SettingChange => ({
    id: "1",
    action,
    details,
    by: null,
    withKey: false,
    at: AT,
  });

  test("tells a value from following the default", () => {
    expect(changeLine(entry("setting.value", { on: "default", from: 3, to: 4 }))).toMatchObject({
      what: "value",
      channel: null,
      from: { follows: false, value: 3 },
      to: { follows: false, value: 4 },
    });
    expect(
      changeLine(entry("setting.value", { channel: "dev", from: null, to: true, reason: "Try" })),
    ).toMatchObject({ channel: "dev", from: { follows: true }, note: "Try" });
    expect(
      changeLine(entry("setting.clear", { channel: "dev", from: false, to: null })),
    ).toMatchObject({ from: { follows: false, value: false }, to: { follows: true } });
  });

  test("names what was edited and survives an entry it does not know", () => {
    expect(changeLine(entry("setting.edit", { to: { maximum: 9, colour: 1 } }))).toMatchObject({
      what: "edited",
      fields: ["maximum"],
    });
    expect(changeLine(entry("setting.other")).what).toBe("other");
  });
});
