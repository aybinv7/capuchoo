import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { uploadArtifact, UploadTimeoutError } from "./http.js";

let server: http.Server;
let folder: string;
let file: string;
let received: Promise<void>;
let endpoint: string;

beforeEach(async () => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "capuchoo-upload-"));
  file = path.join(folder, "bundle.zip");
  fs.writeFileSync(file, "zip");
  received = new Promise((resolve) => {
    server = http.createServer(() => resolve());
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(() => {
  server.closeAllConnections();
  server.close();
  fs.rmSync(folder, { recursive: true, force: true });
});

const upload = (options: { signal?: AbortSignal; timeoutMs?: number }) =>
  uploadArtifact("/upload", file, {}, { endpoint, apiKey: "key", ...options });

describe("uploadArtifact against a server that never answers", () => {
  it("stops at once when told to, with the reason it was given", async () => {
    const stop = new AbortController();
    const reason = new Error("Interrupted");
    const sending = upload({ signal: stop.signal });
    void received.then(() => stop.abort(reason));
    await expect(sending).rejects.toBe(reason);
  });

  it("still gives up by itself, and calls that a timeout", async () => {
    await expect(
      upload({ signal: new AbortController().signal, timeoutMs: 50 }),
    ).rejects.toBeInstanceOf(UploadTimeoutError);
  });
});
