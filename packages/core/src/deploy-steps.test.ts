import { describe, expect, it } from "vite-plus/test";
import { deploySteps, type DeployEvent, type DeployEventStatus } from "./deploy-steps.js";

const at = (second: number) => `2026-12-26T07:48:${String(second).padStart(2, "0")}.000Z`;

const log = (...entries: Array<[string, DeployEventStatus, string?]>): DeployEvent[] =>
  entries.map(([step, status, message], index) => ({
    step,
    status,
    message: message ?? null,
    created_at: at(index),
  }));

const read = (events: DeployEvent[], deploy: Parameters<typeof deploySteps>[1]) =>
  deploySteps(events, deploy).map((entry) => [entry.step, entry.status]);

describe("deploySteps", () => {
  it("reads the log of a finished deploy as one ended step each", () => {
    const events = log(
      ["resolve", "running", "Resolving flavour and version"],
      ["resolve", "succeeded"],
      ["assets", "running", "Generating launcher assets"],
      ["assets", "skipped", "no launcher artwork"],
      ["upload", "running", "Uploading to Capuchoo"],
      ["upload", "succeeded"],
    );
    expect(deploySteps(events, "succeeded")).toEqual([
      {
        step: "resolve",
        status: "succeeded",
        message: "Resolving flavour and version",
        started_at: at(0),
        ended_at: at(1),
      },
      {
        step: "assets",
        status: "skipped",
        message: "no launcher artwork",
        started_at: at(2),
        ended_at: at(3),
      },
      {
        step: "upload",
        status: "succeeded",
        message: "Uploading to Capuchoo",
        started_at: at(4),
        ended_at: at(5),
      },
    ]);
  });

  it("shows one step running while a deploy is under way", () => {
    const events = log(["resolve", "running"], ["resolve", "succeeded"], ["web", "running"]);
    expect(read(events, "running")).toEqual([
      ["resolve", "succeeded"],
      ["web", "running"],
    ]);
  });

  it("closes a step whose end was lost once another starts", () => {
    const events = log(["resolve", "running"], ["web", "running"], ["bundle", "running"]);
    expect(read(events, "running")).toEqual([
      ["resolve", "succeeded"],
      ["web", "succeeded"],
      ["bundle", "running"],
    ]);
  });

  it("ends the last open step with the deploy, without claiming a success that was not one", () => {
    const events = log(["web", "running"], ["web", "succeeded"], ["upload", "running"]);
    expect(read(events, "succeeded")[1]).toEqual(["upload", "succeeded"]);
    expect(read(events, "failed")[1]).toEqual(["upload", "cancelled"]);
    expect(read(events, "cancelled")[1]).toEqual(["upload", "cancelled"]);
  });

  it("follows the CLI's order, then the order of appearance", () => {
    const events = log(
      ["resolve", "running"],
      ["resolve", "succeeded"],
      ["custom", "succeeded"],
      ["upload", "succeeded"],
      ["web", "succeeded"],
    );
    expect(read(events, "running").map(([step]) => step)).toEqual([
      "resolve",
      "web",
      "upload",
      "custom",
    ]);
  });

  it("lets an info event carry a message without changing the status", () => {
    const events = log(["sign", "running"], ["sign", "info", "key a1b2"]);
    expect(deploySteps(events, "running")[0]).toMatchObject({
      status: "running",
      message: "key a1b2",
      ended_at: null,
    });
    expect(read(log(["sign", "info", "note"]), "succeeded")).toEqual([["sign", "info"]]);
  });
});
