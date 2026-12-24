import { describe, expect, it } from "vite-plus/test";
import {
  productionPhrase,
  servedSetting,
  settingEffects,
  settingShapeProblem,
  settingValueProblem,
  type SettingChannel,
  type SettingShape,
} from "./app-settings.js";

const shape = (over: Partial<SettingShape>): SettingShape => ({
  kind: "text",
  minimum: null,
  maximum: null,
  choices: null,
  ...over,
});

const CHANNELS: SettingChannel[] = [
  { name: "dev", environment: "dev" },
  { name: "prod", environment: "prod" },
  { name: "prod-acme", environment: "prod" },
];

describe("settingShapeProblem", () => {
  it("accepts each kind", () => {
    expect(settingShapeProblem(shape({ kind: "boolean" }))).toBeNull();
    expect(settingShapeProblem(shape({ kind: "integer" }))).toBeNull();
    expect(settingShapeProblem(shape({ kind: "integer", minimum: 1, maximum: 1 }))).toBeNull();
    expect(settingShapeProblem(shape({ kind: "choice", choices: ["a", "b"] }))).toBeNull();
  });

  it.each([
    shape({ kind: "integer", minimum: 5, maximum: 4 }),
    shape({ kind: "integer", minimum: 0.5 }),
    shape({ kind: "integer", maximum: Number.NaN }),
    shape({ kind: "text", maximum: 5 }),
    shape({ kind: "boolean", choices: ["a", "b"] }),
    shape({ kind: "choice" }),
    shape({ kind: "choice", choices: ["only"] }),
    shape({ kind: "choice", choices: ["a", "a"] }),
    shape({ kind: "choice", choices: ["a", " b"] }),
    shape({ kind: "choice", choices: ["a", ""] }),
    shape({ kind: "choice", choices: Array.from({ length: 21 }, (_, index) => `c${index}`) }),
  ])("refuses $kind $minimum $maximum $choices", (bad) => {
    expect(settingShapeProblem(bad)).toEqual(expect.any(String));
  });
});

describe("settingValueProblem", () => {
  const perDay = shape({ kind: "integer", minimum: 1, maximum: 50 });
  const look = shape({ kind: "choice", choices: ["lemma", "chrome"] });

  it.each([
    [shape({ kind: "boolean" }), false],
    [perDay, 1],
    [perDay, 50],
    [look, "chrome"],
    [shape({ kind: "text" }), ""],
  ])("accepts a value that fits", (setting, value) => {
    expect(settingValueProblem(setting, value)).toBeNull();
  });

  it.each([
    [shape({ kind: "boolean" }), "true"],
    [perDay, 0],
    [perDay, 51],
    [perDay, 2.5],
    [perDay, "3"],
    [perDay, null],
    [look, "gold"],
    [look, undefined],
    [shape({ kind: "text" }), 4],
    [shape({ kind: "text" }), "x".repeat(2_001)],
  ])("refuses one that does not", (setting, value) => {
    expect(settingValueProblem(setting, value)).toEqual(expect.any(String));
  });
});

describe("servedSetting", () => {
  const values = { default: 3, channels: { dev: 10 } };

  it("gives a channel its own value, and the default to every other", () => {
    expect(servedSetting(values, "dev")).toBe(10);
    expect(servedSetting(values, "prod")).toBe(3);
    expect(servedSetting(values, null)).toBe(3);
  });

  it("does not mistake what every object has for a channel's value", () => {
    expect(servedSetting(values, "constructor")).toBe(3);
  });
});

describe("settingEffects", () => {
  it("names only the channels whose value moves", () => {
    const before = { default: 3, channels: { dev: 10, prod: 5 } };
    expect(settingEffects(CHANNELS, before, { ...before, default: 4 })).toEqual([
      { channel: "prod-acme", environment: "prod", from: 3, to: 4 },
    ]);
  });

  it("an override that repeats the default changes nothing", () => {
    const before = { default: 3, channels: {} };
    expect(settingEffects(CHANNELS, before, { default: 3, channels: { prod: 3 } })).toEqual([]);
  });

  it("a new setting reaches every channel, and a deleted one leaves them all", () => {
    const values = { default: false, channels: {} };
    expect(settingEffects(CHANNELS, null, values).map((effect) => effect.from)).toEqual([
      null,
      null,
      null,
    ]);
    expect(settingEffects(CHANNELS, values, null).map((effect) => effect.to)).toEqual([
      null,
      null,
      null,
    ]);
  });
});

describe("productionPhrase", () => {
  const values = { default: 3, channels: { "prod-acme": 3 } };

  it("asks for nothing while production keeps what it has", () => {
    const after = { default: 3, channels: { ...values.channels, dev: 9 } };
    expect(productionPhrase(settingEffects(CHANNELS, values, after))).toBeNull();
  });

  it("asks for the channel's name when it is one, and for the word when there are several", () => {
    expect(productionPhrase(settingEffects(CHANNELS, values, { ...values, default: 4 }))).toBe(
      "prod",
    );
    expect(productionPhrase(settingEffects(CHANNELS, values, { default: 4, channels: {} }))).toBe(
      "production",
    );
  });
});
