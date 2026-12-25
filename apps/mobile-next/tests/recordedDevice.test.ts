import { describe, expect, test } from "vite-plus/test";
import { recordedDeviceLabel } from "../src/shared/utils/device/recordedDevice.js";

describe("recordedDeviceLabel", () => {
  test("names the phone as it is sold, else by maker and code", () => {
    const facts = { manufacturer: "Xiaomi", model: "24117RN76G" };
    expect(recordedDeviceLabel({ ...facts, model_name: "Redmi Note 14" }, "x")).toBe(
      "Redmi Note 14",
    );
    expect(recordedDeviceLabel(JSON.stringify({ ...facts, model_name: null }), "x")).toBe(
      "Xiaomi 24117RN76G",
    );
  });

  test("falls back when nothing readable was reported", () => {
    for (const device of [null, undefined, "", "{", "null", "{}", { model: 7 }])
      expect(recordedDeviceLabel(device, "hw-1")).toBe("hw-1");
  });
});
