import {
  BASE,
  createTestContext,
  fakeZip,
  seedApp,
  uploadForm,
  type TestContext,
} from "../harness";
import { expect } from "vite-plus/test";

export const DAY_MS = 86_400_000;
export const PHONE =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126 Mobile";
export const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15";

export interface Link {
  id: string;
  url: string | null;
  target: string;
  channel_name: string | null;
  version_name: string | null;
  environment: string | null;
  expires_at: string;
  created_by: string | null;
  downloads: number;
}

export const pathOf = (link: Link) => link.url!.slice(BASE.length);

/** An app with its owner, and the few calls every share-link test makes against it. */
export async function shareContext() {
  const ctx: TestContext = await createTestContext();
  const owner = await ctx.user("owner@acme.test");
  const { app, channels } = await seedApp(ctx, owner.token);

  async function upload(channel: "dev" | "prod", version: string, code: number) {
    const response = await ctx.request("/api/admin/native-upload", {
      method: "POST",
      token: owner.token,
      body: uploadForm(
        {
          app_id: "com.acme.app",
          channel,
          platform: "android",
          flavour: channel,
          version_name: version,
          version_code: String(code),
          release_notes: `First line of ${version}\nSecond <b>line</b>`,
        },
        fakeZip(`${channel}-${version}`),
        "app.apk",
      ),
    });
    expect(response.status).toBe(201);
    return ((await response.json()) as { native: { id: string } }).native;
  }

  async function send(method: string, path = "", json?: unknown, token = owner.token) {
    const response = await ctx.request(`/api/apps/${app.id}/share-links${path}`, {
      method,
      token,
      ...(json === undefined ? {} : { json }),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  }

  return {
    ctx,
    owner,
    app: app as { id: string },
    channels,
    upload,
    send,

    async shareChannel(name = "dev", days = 7): Promise<Link> {
      const made = await send("POST", "", {
        target: "channel",
        id: channels[name]!.id,
        expires_in_days: days,
      });
      expect(made.status).toBe(201);
      return made.body;
    },

    async member(role: "tester" | "developer") {
      const person = await ctx.user(`${role}@acme.test`);
      await ctx.request(`/api/apps/${app.id}/permissions`, {
        method: "POST",
        token: owner.token,
        json: { email: person.email, role },
      });
      return person;
    },

    async open(link: Link, headers: Record<string, string> = { "user-agent": PHONE }) {
      const response = await ctx.request(pathOf(link), { headers });
      return { status: response.status, headers: response.headers, html: await response.text() };
    },

    passTime(ms: number) {
      const later = Date.now() + ms;
      ctx.deps.now = () => new Date(later);
    },
  };
}

export type ShareContext = Awaited<ReturnType<typeof shareContext>>;
