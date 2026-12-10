// Starts a bridge on a random port with a throwaway cache folder.
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createBridge } from "../../bridge/server.mjs";

const quiet = { log() {}, error() {} };
export const TOKEN = "test-token-0123456789abcdef";

export async function startBridge(options = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), "division-test-"));
  const cache = path.join(root, "cache");
  const server = createBridge({ cache, log: quiet, token: TOKEN, ...options });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    root,
    cache,
    url,
    post: (body, headers = {}) =>
      fetch(`${url}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Division-Token": TOKEN, ...headers },
        body: typeof body === "string" ? body : JSON.stringify(body),
      }),
    async close() {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
      await rm(root, { recursive: true, force: true });
    },
  };
}

export function manifest(overrides = {}) {
  return {
    format: "division-manifest@1",
    library: "Test library",
    version: 1,
    exportedAt: "2026-12-06T00:00:00.000Z",
    count: 1,
    components: [
      {
        id: "1:1",
        key: "k1",
        name: "Dot",
        set: null,
        variant: null,
        page: "Components",
        svg: "assets/components/dot-1_1.svg",
        thumb: "assets/components/dot-1_1.png",
        width: 8,
        height: 8,
        hash: "00000000",
        changedInVersion: 1,
      },
    ],
    ...overrides,
  };
}
