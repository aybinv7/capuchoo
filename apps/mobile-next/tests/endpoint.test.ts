import { describe, expect, test } from "vite-plus/test";
import { endpointHost, normalizeEndpoint } from "../src/shared/api/endpoint.js";

describe("normalizeEndpoint", () => {
  test.each([
    ["capuchoo.example.com", "https://capuchoo.example.com"],
    ["https://capuchoo.example.com/", "https://capuchoo.example.com"],
    ["  https://capuchoo.example.com/api/  ", "https://capuchoo.example.com"],
    ["https://example.com/capuchoo/api", "https://example.com/capuchoo"],
    ["http://localhost:3000", "http://localhost:3000"],
    ["http://capuchoo.test", "http://capuchoo.test"],
    ["capuchoo.example.com:8443", "https://capuchoo.example.com:8443"],
  ])("%s becomes %s", (input, expected) => {
    expect(normalizeEndpoint(input)).toBe(expected);
  });

  test("an empty address is refused as empty", () => {
    expect(() => normalizeEndpoint("   ")).toThrow("empty");
  });

  test("plain http to a public host is refused, a token would travel in clear", () => {
    expect(() => normalizeEndpoint("http://capuchoo.example.com")).toThrow("insecure");
  });

  test("a scheme other than http or https is refused", () => {
    expect(() => normalizeEndpoint("ftp://capuchoo.example.com")).toThrow("scheme");
  });
});

test("endpointHost labels an endpoint by its host", () => {
  expect(endpointHost("https://capuchoo.example.com:8443/sub")).toBe("capuchoo.example.com:8443");
  expect(endpointHost("not a url")).toBe("not a url");
});
