import { describe, expect, it } from "vite-plus/test";
import { deviceTitle, sessionDeviceTitle } from "./device-title";

const hardware = { manufacturer: "Xiaomi", model: "24117RN76G" };

describe("deviceTitle", () => {
  it("prefers the owner's name, then what the model is sold as, then the code", () => {
    expect(deviceTitle({ ...hardware, model_name: "Redmi Note 14", device_name: "Van 3" })).toBe(
      "Van 3",
    );
    expect(
      deviceTitle({ ...hardware, model_name: "Redmi Note 14", device_name: "24117RN76G" }),
    ).toBe("Redmi Note 14");
    expect(deviceTitle(hardware)).toBe("Xiaomi 24117RN76G");
    expect(deviceTitle({})).toBe("Unknown device");
  });
});

describe("sessionDeviceTitle", () => {
  it("names the phone, and falls back to the reported id", () => {
    expect(
      sessionDeviceTitle({ device_id: "d-1", device: hardware, model_name: "Redmi Note 14" }),
    ).toBe("Redmi Note 14");
    expect(sessionDeviceTitle({ device_id: "d-1", device: hardware })).toBe("Xiaomi 24117RN76G");
    expect(sessionDeviceTitle({ device_id: "d-1", device: null })).toBe("d-1");
  });
});
