import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { marketingNames } from "../src/services/device-models/marketing-names";
import { decodeCatalogue, parseCatalogue } from "../src/services/device-models/parse-catalogue";
import { refreshDeviceModels } from "../src/services/device-models/refresh";
import { createTestContext, seedApp, type TestContext } from "./harness";

const HEADER = "Retail Branding,Marketing Name,Device,Model";

const LIST = [
  HEADER,
  '"Redmi","Redmi Note 14","tanzanite","24117RN76G"',
  '"Samsung","Galaxy S9","starlte","SM-G960F"',
  '"Google","Pixel 8","shiba","Pixel 8"',
  '"realme","RMX3710","RE58C2","RMX3710"',
  '"realme","realme C55","RE58C2","RMX3710"',
  '"Oppo","A18","OP5AFFL1","CPH2591"',
  '"Oppo","OPPO A18","OP5AFFL1","CPH2591"',
  '"Redmi","Mi 9T Pro","raphaelin","Redmi K20 Pro"',
  '"Redmi","Redmi K20 Pro","raphael","Redmi K20 Pro"',
  '"Honor","HONOR X7b","HNCLK","CLK-NX1"',
  '"Honor","HONOR 90 Smart","HNCLK","CLK-NX1"',
  '"Huawei","HONOR 9X","HWSTK-HF","STK-L22"',
  '"Huawei","HUAWEI Y9s","HWSTK-HF","STK-L22"',
  '"Huawei","Y9 Prime 2019","HWSTK-HF","STK-L22"',
  '"Doogee","Tab One","tab","TAB-1"',
  '"Blackview","Slate ""Mini"", 8","tab","TAB-1"',
  '"","","gone","NONE-1"',
  '"Itel","ITEL","tv","SMART TV"',
].join("\r\n");

const utf16 = (text: string) => {
  const bytes = Buffer.from(`\uFEFF${text}`, "utf16le");
  return new Uint8Array(bytes);
};

function serving(body: BodyInit | null, init: ResponseInit = {}) {
  const requests: Headers[] = [];
  const fetcher: typeof globalThis.fetch = async (_input, request) => {
    requests.push(new Headers(request?.headers));
    return new Response(body, init);
  };
  return { fetcher, requests };
}

describe("the names in the catalogue", () => {
  const names = marketingNames(parseCatalogue(decodeCatalogue(utf16(LIST))));
  const nameOf = (model: string) =>
    names.filter((row) => row.model === model).map((row) => [row.maker, row.name]);

  it("read as people say them, brand first and only once", () => {
    expect(nameOf("24117RN76G")).toEqual([["", "Redmi Note 14"]]);
    expect(nameOf("SM-G960F")).toEqual([["", "Samsung Galaxy S9"]]);
    expect(nameOf("CPH2591")).toEqual([["", "OPPO A18"]]);
  });

  it("are never just the code, nor just the brand", () => {
    expect(nameOf("RMX3710")).toEqual([["", "realme C55"]]);
    expect(nameOf("Pixel 8")).toEqual([]);
    expect(nameOf("Redmi K20 Pro")).toEqual([]);
    expect(nameOf("SMART TV")).toEqual([]);
    expect(nameOf("NONE-1")).toEqual([]);
  });

  it("show both names of a phone sold under two, and none when there are more", () => {
    expect(nameOf("CLK-NX1")).toEqual([["", "HONOR 90 Smart / X7b"]]);
    expect(nameOf("STK-L22")).toEqual([]);
  });

  it("belong to one maker when several use the same code", () => {
    expect(nameOf("TAB-1")).toEqual([
      ["doogee", "Doogee Tab One"],
      ["blackview", 'Blackview Slate "Mini", 8'],
    ]);
  });

  it("are refused when the columns are not the expected ones", () => {
    expect(() => parseCatalogue("Model,Marketing Name\na,b")).toThrow(/header/);
    expect(() => parseCatalogue("<html></html>")).toThrow(/header/);
  });
});

describe("device names", () => {
  let ctx: TestContext;
  let owner: { id: string; token: string };
  let appId: string;

  beforeEach(async () => {
    ctx = await createTestContext();
    owner = await ctx.user("owner@acme.test");
    appId = (await seedApp(ctx, owner.token)).app.id;
  });
  afterEach(async () => {
    await ctx.close();
  });

  const get = async (path: string) => (await ctx.request(path, { token: owner.token })).json();

  const check = (deviceId: string, manufacturer: string, model: string) =>
    ctx.request("/api/update", {
      method: "POST",
      json: {
        app_id: "com.acme.app",
        device_id: deviceId,
        platform: "android",
        version_name: "builtin",
        version_code: "10",
        manufacturer,
        model,
      },
    });

  it("are returned by the list, the detail and the activity feed, and found by search", async () => {
    await check("phone-1", "Xiaomi", "24117RN76G");
    await check("tablet-1", "DOOGEE", "TAB-1");
    await check("tablet-2", "Other", "TAB-1");
    const refresh = await refreshDeviceModels(ctx.deps, serving(utf16(LIST)).fetcher, 1);
    expect(refresh).toBe("updated");

    const { devices } = await get(`/api/apps/${appId}/devices`);
    const names = Object.fromEntries(
      devices.map((device: { device_id: string; model_name: string | null }) => [
        device.device_id,
        device.model_name,
      ]),
    );
    expect(names).toEqual({
      "phone-1": "Redmi Note 14",
      "tablet-1": "Doogee Tab One",
      "tablet-2": null,
    });

    const found = await get(`/api/apps/${appId}/devices?search=redmi%20note`);
    expect(found.total).toBe(1);
    expect(found.devices[0]).toMatchObject({ model: "24117RN76G", model_name: "Redmi Note 14" });

    const detail = await get(`/api/devices/${found.devices[0].id}`);
    expect(detail).toMatchObject({ model: "24117RN76G", model_name: "Redmi Note 14" });

    const activity = await get(`/api/apps/${appId}/device-events`);
    expect(
      activity.events.map((event: { device: { model_name: string } }) => event.device.model_name),
    ).toContain("Redmi Note 14");
  });

  it("are downloaded weekly at most, and only again when the list changed", async () => {
    const first = serving(utf16(LIST), { headers: { etag: '"v1"' } });
    expect(await refreshDeviceModels(ctx.deps, first.fetcher, 1)).toBe("updated");
    expect(first.requests[0]!.has("if-none-match")).toBe(false);
    expect(await refreshDeviceModels(ctx.deps, first.fetcher, 1)).toBe("fresh");
    expect(first.requests).toHaveLength(1);

    const later = { ...ctx.deps, now: () => new Date(Date.now() + 8 * 86_400_000) };
    const second = serving(null, { status: 304 });
    expect(await refreshDeviceModels(later, second.fetcher, 1)).toBe("unchanged");
    expect(second.requests[0]!.get("if-none-match")).toBe('"v1"');
    expect(await refreshDeviceModels(later, second.fetcher, 1)).toBe("fresh");
  });

  it("survive a list that is down, truncated or not a list", async () => {
    await refreshDeviceModels(ctx.deps, serving(utf16(LIST)).fetcher, 1);
    const later = { ...ctx.deps, now: () => new Date(Date.now() + 8 * 86_400_000) };
    for (const broken of [
      serving("no", { status: 503 }),
      serving("<html></html>"),
      serving(utf16(`${HEADER}\r\n`)),
    ])
      await expect(refreshDeviceModels(later, broken.fetcher, 1)).rejects.toThrow();
    const kept = await ctx.db.selectFrom("device_models").select("name").execute();
    expect(kept.map((row) => row.name)).toContain("Redmi Note 14");
  });

  it("can be turned off", async () => {
    const off = {
      ...ctx.deps,
      config: { ...ctx.deps.config, DEVICE_CATALOGUE_URL: "off" as const },
    };
    const { fetcher, requests } = serving(utf16(LIST));
    expect(await refreshDeviceModels(off, fetcher, 1)).toBe("disabled");
    expect(requests).toHaveLength(0);
  });
});
