import { describe, expect, it } from "vite-plus/test";
import { deviceLabel, modelLabel } from "./device-name.js";

describe("modelLabel", () => {
  it("prefers what the model is sold as over its code", () => {
    expect(
      modelLabel({ model_name: "Redmi Note 14", manufacturer: "Xiaomi", model: "24117RN76G" }),
    ).toBe("Redmi Note 14");
  });

  it("falls back to maker and code, without saying the maker twice", () => {
    expect(modelLabel({ manufacturer: "Google", model: "Pixel 8" })).toBe("Google Pixel 8");
    expect(modelLabel({ manufacturer: "TECNO", model: "TECNO KE5" })).toBe("TECNO KE5");
    expect(modelLabel({ model: "SM-G960F" })).toBe("SM-G960F");
    expect(modelLabel({ manufacturer: "Samsung" })).toBe("Samsung");
    expect(modelLabel({ manufacturer: null, model: "" })).toBeNull();
  });
});

describe("deviceLabel", () => {
  const phone = { model_name: "Samsung Galaxy S9", manufacturer: "samsung", model: "SM-G960F" };

  it("uses the name the owner gave the phone", () => {
    expect(deviceLabel({ ...phone, device_name: "Warehouse 2" })).toBe("Warehouse 2");
  });

  it("does not take the model code for a name", () => {
    expect(deviceLabel({ ...phone, device_name: "SM-G960F" })).toBe("Samsung Galaxy S9");
    expect(deviceLabel({ ...phone, device_name: " " })).toBe("Samsung Galaxy S9");
    expect(deviceLabel({})).toBeNull();
  });
});
