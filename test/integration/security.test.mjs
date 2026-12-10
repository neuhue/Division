// Who may write to the bridge, and what happens to oversized exports.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { access, mkdtemp, readFile, stat, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { startBridge, manifest, TOKEN } from "../support/bridge.mjs";
import { createBridge } from "../../bridge/server.mjs";
import { loadOrCreateToken, readToken } from "../../bridge/token.mjs";

let b;
beforeEach(async () => { b = await startBridge({ maxBytes: 4096 }); });
afterEach(async () => { await b.close(); });

const exists = (p) => access(p).then(() => true, () => false);
const body = () => ({ manifest: manifest(), files: [] });

test("export without a token is 401 and writes nothing", async () => {
  const res = await b.post(body(), { "X-Division-Token": "" });
  assert.equal(res.status, 401);
  assert.match((await res.json()).error, /token/);
  assert.equal(await exists(path.join(b.cache, "manifest.json")), false);
});

test("export with a wrong token is 401", async () => {
  const res = await b.post(body(), { "X-Division-Token": TOKEN.replace(/.$/, "X") });
  assert.equal(res.status, 401);
});

test("export with the right token from the plugin's null origin works", async () => {
  const res = await b.post(body(), { Origin: "null" });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("access-control-allow-origin"), "null");
});

test("a web page origin is 403 even with the right token", async () => {
  const res = await b.post(body(), { Origin: "https://evil.example" });
  assert.equal(res.status, 403);
  assert.equal(await exists(path.join(b.cache, "manifest.json")), false);
});

test("CORS preflight allows the token header for the plugin only", async () => {
  const ok = await fetch(`${b.url}/export`, {
    method: "OPTIONS",
    headers: { Origin: "null", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type,x-division-token" },
  });
  assert.equal(ok.status, 204);
  assert.match(ok.headers.get("access-control-allow-headers"), /X-Division-Token/i);
  const evil = await fetch(`${b.url}/export`, { method: "OPTIONS", headers: { Origin: "https://evil.example" } });
  assert.equal(evil.status, 403);
});

test("health says whether the token is right, and hides the cache path from the plugin", async () => {
  const plain = await (await fetch(`${b.url}/health`)).json();
  assert.deepEqual(plain, { ok: true, tokenOk: false, cache: b.cache });
  const plugin = await (await fetch(`${b.url}/health`, { headers: { Origin: "null", "X-Division-Token": TOKEN } })).json();
  assert.deepEqual(plugin, { ok: true, tokenOk: true });
});

test("an oversized export gets 413 (declared size)", async () => {
  const big = body();
  big.files = [{ path: "assets/big.svg", encoding: "utf8", data: "x".repeat(10_000) }];
  const res = await b.post(big);
  assert.equal(res.status, 413);
  assert.match((await res.json()).error, /larger than/);
  assert.equal(await exists(path.join(b.cache, "assets/big.svg")), false);
});

test("an oversized export gets 413 (streamed without a declared size)", async () => {
  const { port } = new URL(b.url);
  const status = await new Promise((resolve, reject) => {
    const req = http.request({
      host: "127.0.0.1", port, path: "/export", method: "POST",
      headers: { "Content-Type": "application/json", "X-Division-Token": TOKEN, "Transfer-Encoding": "chunked" },
    }, (res) => { res.resume(); resolve(res.statusCode); });
    req.on("error", reject);
    req.write('{"manifest":' + JSON.stringify(manifest()) + ',"files":[{"path":"assets/x.svg","encoding":"utf8","data":"');
    req.write("x".repeat(10_000));
    req.end('"}]}');
  });
  assert.equal(status, 413);
  assert.equal(await exists(path.join(b.cache, "manifest.json")), false);
});

test("the bridge refuses to start without a proper token", () => {
  assert.throws(() => createBridge({ cache: b.cache }), /token/);
  assert.throws(() => createBridge({ cache: b.cache, token: "short" }), /token/);
});

test("the token file is created once, private, and reused", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "division-token-"));
  try {
    const file = path.join(dir, "nested", "bridge-token");
    assert.equal(await readToken(file), null);
    const first = await loadOrCreateToken(file);
    assert.equal(first.created, true);
    assert.match(first.token, /^[A-Za-z0-9_-]{32}$/);
    const again = await loadOrCreateToken(file);
    assert.deepEqual(again, { token: first.token, created: false });
    assert.equal((await readFile(file, "utf8")).trim(), first.token);
    if (process.platform !== "win32") assert.equal((await stat(file)).mode & 0o777, 0o600);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
