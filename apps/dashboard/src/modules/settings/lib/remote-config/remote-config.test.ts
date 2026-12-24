import type { SettingShape } from "@capuchoo/core";
import { describe, expect, it } from "vite-plus/test";
import type { SettingChangeEntry } from "../../types/remote-settings.types";
import type { ConfigEntry } from "../../types/settings.types";
import { changeWords } from "./change-words";
import { keyProblem, newDefinition, shapeOf, shapeProblem } from "./definition-draft";
import { kindOfEntry } from "./from-untyped";
import { shapeWords, valueWords } from "./setting-words";
import { draftOf, readDraft } from "./value-draft";

const shape = (overrides: Partial<SettingShape>): SettingShape => ({
  kind: "text",
  minimum: null,
  maximum: null,
  choices: null,
  ...overrides,
});

const perDay = shape({ kind: "integer", minimum: 1, maximum: 50 });

describe("what a setting may be, in words", () => {
  it.each([
    [shape({ kind: "boolean" }), "On or off"],
    [perDay, "Whole number, 1 to 50"],
    [shape({ kind: "integer", minimum: 0 }), "Whole number, at least 0"],
    [shape({ kind: "integer", maximum: 9 }), "Whole number, at most 9"],
    [shape({ kind: "choice", choices: ["wall", "gallery"] }), "One of wall, gallery"],
  ])("%j is %s", (value, words) => expect(shapeWords(value)).toBe(words));

  it("says a value as a person would", () => {
    expect([true, false, 0, "", "wall", null].map(valueWords)).toEqual([
      "On",
      "Off",
      "0",
      "empty",
      "wall",
      "built in",
    ]);
  });
});

describe("a value being typed", () => {
  it("comes back as what it was", () => {
    expect(readDraft(shape({ kind: "boolean" }), draftOf(false)).value).toBe(false);
    expect(readDraft(shape({ kind: "boolean" }), draftOf(true)).value).toBe(true);
    expect(readDraft(perDay, draftOf(3)).value).toBe(3);
    expect(readDraft(shape({}), draftOf("")).value).toBe("");
  });

  it.each(["", "3.5", "three", "0", "51", "1e1"])("%j is not a number of Moments", (draft) => {
    expect(readDraft(perDay, draft)).toEqual({
      value: null,
      problem: expect.any(String) as unknown,
    });
  });
});

describe("a line of history", () => {
  const entry = (action: string, details: unknown): SettingChangeEntry => ({
    id: "1",
    action,
    details,
    by: "a@b.test",
    with_key: false,
    at: "2026-12-24T00:00:00.000Z",
  });

  it("names the channel, or the default", () => {
    expect(changeWords(entry("setting.value", { on: "default", from: 3, to: 4 }))).toEqual({
      title: "Default",
      from: "3",
      to: "4",
      note: null,
    });
    expect(
      changeWords(entry("setting.value", { channel: "dev", from: null, to: true, reason: "Try" })),
    ).toEqual({ title: "dev", from: "default", to: "On", note: "Try" });
    expect(changeWords(entry("setting.clear", { channel: "dev", from: false, to: null }))).toEqual({
      title: "dev",
      from: "Off",
      to: "default",
      note: null,
    });
  });

  it("says what was edited, and survives an entry it does not know", () => {
    expect(changeWords(entry("setting.edit", { to: { maximum: 9, choices: [] } })).title).toBe(
      "Edited the most and the choices",
    );
    expect(changeWords(entry("setting.other", null)).title).toBe("setting.other");
  });
});

describe("giving an older entry a type", () => {
  it.each([
    ["boolean", "true", "boolean"],
    ["number", "3", "integer"],
    ["number", "0.5", null],
    ["string", "wall", "text"],
    ["json", "{}", null],
  ] as const)("%s %s becomes %s", (value_type, value, kind) => {
    expect(kindOfEntry({ value_type, value } as ConfigEntry)).toBe(kind);
  });
});

describe("a setting being defined", () => {
  const draft = { ...newDefinition(), minimum: "1", maximum: "fifty", choices: ["a", "b"] };

  it("only keeps what belongs to its kind", () => {
    expect(shapeOf(draft)).toEqual(shape({ kind: "boolean" }));
    expect(shapeOf({ ...draft, kind: "choice" }).choices).toEqual(["a", "b"]);
    expect(shapeOf({ ...draft, kind: "integer", maximum: " 50 " })).toEqual(perDay);
  });

  it("says what is wrong with a limit or a key", () => {
    expect(shapeProblem({ ...draft, kind: "integer" })).toBe("A limit is a whole number.");
    expect(shapeProblem(draft)).toBeNull();
    expect(keyProblem("", [])).toBeNull();
    expect(keyProblem("2fast", [])).not.toBeNull();
    expect(keyProblem("look", ["look"])).toBe("There is a setting with this key.");
    expect(keyProblem("look", [])).toBeNull();
  });
});
