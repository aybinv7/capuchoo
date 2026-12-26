import { describe, expect, it } from "vite-plus/test";
import { actionDetail, actionsFor } from "./run-actions";
import { channelHint, type ChannelHintFacts } from "./run-hints";

const hint = (overrides: Partial<ChannelHintFacts> = {}) =>
  channelHint({
    ref: "main",
    channel: "dev",
    derived: "prod",
    production: false,
    sharedBuilds: false,
    ...overrides,
  });

describe("channelHint", () => {
  it("says when the run does not go where a push does", () => {
    expect(hint()).toBe("A push to main publishes to prod. This run goes to dev.");
    expect(hint({ channel: "prod", production: true })).toBe("Where a push to main publishes.");
    expect(hint({ ref: "feature/x", derived: null })).toContain("Publishes feature/x to dev");
  });

  it("points to Promote instead of a second build for production", () => {
    expect(hint({ channel: "prod", production: true, sharedBuilds: true })).toContain("Promote");
  });
});

describe("the actions offered", () => {
  it("offers a delivery to a client only to an app that has one", () => {
    expect(actionsFor({ clients: 0 }).map((entry) => entry.action)).not.toContain("deliver");
    expect(actionsFor({ clients: 1 }).map((entry) => entry.action)).toContain("deliver");
  });

  it("mentions signing only for an app that signs", () => {
    expect(actionDetail("ota", true)).toContain("signs the bundle");
    expect(actionDetail("ota", false)).not.toContain("signs");
  });
});
