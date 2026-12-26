import http from "node:http";
import type { AddressInfo } from "node:net";

const ANSWERS: Record<string, unknown> = {
  "GET /api/auth/me": {
    user: { id: "user-1", email: "owner@acme.test" },
    organizations: [],
    apps: [{ id: "app-1", name: "Acme", role: "admin" }],
  },
  "GET /api/apps/app-1/channels": [
    { id: "channel-1", name: "dev", environment: "dev", kind: "release" },
  ],
  "GET /api/apps/app-1/identifiers": [{ bundle_id: "com.acme.app", flavour: null }],
  "GET /api/apps/app-1/artefacts": { bundles: [], native_builds: [] },
};

/** Enough of a Capuchoo server to prepare a deploy. It refuses, and records, everything else. */
export async function fakeServer() {
  const refused: string[] = [];
  const server = http.createServer((request, response) => {
    const call = `${request.method} ${request.url?.split("?")[0]}`;
    const answer = ANSWERS[call];
    if (answer === undefined) refused.push(call);
    response.writeHead(answer === undefined ? 400 : 200, { "content-type": "application/json" });
    response.end(JSON.stringify(answer ?? { error: "Refused by the test server" }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    refused,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
