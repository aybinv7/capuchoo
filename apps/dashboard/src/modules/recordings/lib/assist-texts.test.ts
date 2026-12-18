import { describe, expect, it } from "vite-plus/test";
import { noticeText, outcomeText } from "./assist-texts";

const at = { id: 1, at: 0 };

describe("outcomeText", () => {
  it("words each way a session ends", () => {
    expect(outcomeText({ reason: "agent" })).toBe("You ended the session.");
    expect(outcomeText({ reason: "error" })).toBe("The connection to the device was lost.");
    expect(outcomeText({ reason: "failed", cause: "refused" })).toBe(
      "The server refused this session; ask again.",
    );
  });

  it("shows why starting failed, or a generic line when nothing said", () => {
    expect(outcomeText({ reason: "failed", cause: "start", error: "Device offline" })).toBe(
      "Device offline",
    );
    expect(outcomeText({ reason: "failed", cause: "start", error: null })).toBe(
      "The session could not start.",
    );
  });
});

describe("noticeText", () => {
  it("words each notice the session raises", () => {
    expect(noticeText({ ...at, tone: "info", kind: "accepted" })).toBe(
      "The user accepted. You see their screen.",
    );
    expect(noticeText({ ...at, tone: "warning", kind: "control-denied" })).toBe(
      "The user kept control.",
    );
    expect(
      noticeText({ ...at, tone: "warning", kind: "refused", action: "tap", reason: "hidden" }),
    ).toBe("tap refused: hidden");
    expect(noticeText({ ...at, tone: "warning", kind: "rate-limited" })).toBe(
      "Slow down: too many commands.",
    );
  });
});
