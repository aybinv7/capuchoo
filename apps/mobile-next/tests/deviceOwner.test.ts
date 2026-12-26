import { describe, expect, test } from "vite-plus/test";
import {
  describeOwner,
  ownedDeviceLabel,
  ownerLabel,
  parseAttributes,
} from "../src/shared/utils/device/deviceOwner.js";

describe("who is on a phone", () => {
  test("the name and email are taken out of what the app attached, and the rest is kept", () => {
    const { owner, rest } = describeOwner({
      user_id: 42,
      name: "Amina B.",
      email: "amina@acme.test",
      shop: "Oran",
      note: "",
      last: null,
    });
    expect(owner).toEqual({ name: "Amina B.", email: "amina@acme.test" });
    expect(rest).toEqual([
      ["user_id", 42],
      ["shop", "Oran"],
    ]);
  });

  test("keys are read whatever their case and separators, the most telling first", () => {
    expect(describeOwner({ login: "ab", Full_Name: "Amina B." }).owner.name).toBe("Amina B.");
    expect(describeOwner({ "user-email": "a@acme.test" }).owner.email).toBe("a@acme.test");
    expect(ownerLabel({ tester: "Karim" })).toBe("Karim");
  });

  test("a login that is an email address is the email, not a name", () => {
    expect(describeOwner({ login: "a@acme.test" })).toEqual({
      owner: { name: null, email: "a@acme.test" },
      rest: [],
    });
    expect(describeOwner({ login: "old@acme.test", email: "new@acme.test" })).toEqual({
      owner: { name: null, email: "new@acme.test" },
      rest: [["login", "old@acme.test"]],
    });
  });

  test("an id is never shown as a person, and nobody is nobody", () => {
    for (const attributes of [{ user_id: 42 }, { name: " " }, { name: {} }, {}, null, undefined])
      expect(ownerLabel(attributes)).toBeNull();
  });

  test("stored JSON is read back, and what is not an object holds nothing", () => {
    expect(ownerLabel('{"name":"Amina B."}')).toBe("Amina B.");
    for (const json of ["", "{", "null", "[1]", '"text"'])
      expect(parseAttributes(json)).toEqual({});
  });

  test("the phone follows the person, once", () => {
    expect(ownedDeviceLabel("Amina B.", "Redmi Note 14")).toBe("Amina B. · Redmi Note 14");
    expect(ownedDeviceLabel(null, "Redmi Note 14")).toBe("Redmi Note 14");
    expect(ownedDeviceLabel("till-3", "till-3")).toBe("till-3");
  });
});
