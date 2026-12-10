// Big libraries go to the bridge in several requests (start, files..., commit).
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, access } from "node:fs/promises";
import path from "node:path";
import { startBridge, manifest, TOKEN } from "../support/bridge.mjs";

let b;
beforeEach(async () => { b = await startBridge(); });
afterEach(async () => { await b.close(); });

const exists = (p) => access(p).then(() => true, () => false);
const call = (route, body = {}, headers = {}) =>
  fetch(`${b.url}${route}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Division-Token": TOKEN, ...headers },
    body: JSON.stringify(body),
  });

function comp(i) {
  const base = `components/dot-${i}`;
  return {
    id: `1:${i}`, key: `k${i}`, name: `Dot ${i}`, set: null, variant: null, page: "Components",
    svg: `assets/${base}.svg`, thumb: `assets/${base}.png`,
    width: 8, height: 8, hash: "00000000", changedInVersion: 1,
  };
}
const svgOf = (i) => `<svg xmlns="http://www.w3.org/2000/svg" data-i="${i}"/>`;
const filesOf = (c, i) => [
  { path: c.svg, encoding: "utf8", data: svgOf(i) },
  { path: c.thumb, encoding: "base64", data: Buffer.from("png" + i).toString("base64") },
];

test("a library sent in three chunks lands only after commit", async () => {
  const comps = [1, 2, 3, 4, 5, 6].map(comp);
  const { batch } = await (await call("/export/batch")).json();
  assert.match(batch, /^[0-9a-f]{16}$/);

  for (let k = 0; k < 3; k++) {
    const part = comps.slice(k * 2, k * 2 + 2).flatMap((c, j) => filesOf(c, k * 2 + j + 1));
    const res = await call(`/export/batch/${batch}/files`, { files: part });
    assert.deepEqual(await res.json(), { ok: true, received: 4 });
  }
  // Nothing visible to the panel yet.
  assert.equal(await exists(path.join(b.cache, "manifest.json")), false);
  assert.equal(await exists(path.join(b.cache, "assets")), false);

  const m = manifest({ count: 6, components: comps });
  const res = await call(`/export/batch/${batch}/commit`, { manifest: m });
  assert.deepEqual(await res.json(), { ok: true, version: 1, written: 12, removed: 0 });
  assert.equal(await readFile(path.join(b.cache, "assets/components/dot-4.svg"), "utf8"), svgOf(4));
  assert.deepEqual(JSON.parse(await readFile(path.join(b.cache, "manifest.json"), "utf8")), m);
  assert.deepEqual(await readdir(path.join(b.cache, ".staging")), []); // staging cleaned up
});

test("cancel throws the staged files away and changes nothing", async () => {
  await b.post({ manifest: manifest(), files: [] }); // an existing v1 library
  const before = await readFile(path.join(b.cache, "manifest.json"), "utf8");
  const { batch } = await (await call("/export/batch")).json();
  await call(`/export/batch/${batch}/files`, { files: filesOf(comp(1), 1) });
  assert.deepEqual(await (await call(`/export/batch/${batch}/cancel`)).json(), { ok: true, cancelled: true });
  assert.deepEqual(await readdir(path.join(b.cache, ".staging")), []);
  assert.equal(await exists(path.join(b.cache, "assets/components/dot-1.svg")), false);
  assert.equal(await readFile(path.join(b.cache, "manifest.json"), "utf8"), before);
  // the batch is gone now
  const late = await call(`/export/batch/${batch}/commit`, { manifest: manifest() });
  assert.equal(late.status, 404);
  assert.match((await late.json()).error, /Export again/);
});

test("an unknown batch id is 404; a malformed one is not a route", async () => {
  assert.equal((await call("/export/batch/0123456789abcdef/files", { files: [] })).status, 404);
  assert.equal((await call("/export/batch/../../x/files", { files: [] })).status, 404);
  assert.equal((await call("/export/batch/ZZZZ/commit")).status, 404);
});

test("every batch route needs the token", async () => {
  assert.equal((await call("/export/batch", {}, { "X-Division-Token": "wrong-token-0123456789" })).status, 401);
  const { batch } = await (await call("/export/batch")).json();
  for (const action of ["files", "commit", "cancel"]) {
    const res = await call(`/export/batch/${batch}/${action}`, {}, { "X-Division-Token": "nope" });
    assert.equal(res.status, 401, action);
  }
});

test("batch routes refuse web-page origins", async () => {
  assert.equal((await call("/export/batch", {}, { Origin: "https://evil.example" })).status, 403);
});

test("a chunk with a path outside the cache writes nothing from that chunk", async () => {
  const { batch } = await (await call("/export/batch")).json();
  const res = await call(`/export/batch/${batch}/files`, {
    files: [
      { path: "assets/ok.svg", encoding: "utf8", data: "<svg/>" },
      { path: "../escape.svg", encoding: "utf8", data: "<svg/>" },
    ],
  });
  assert.equal(res.status, 400);
  assert.deepEqual(await readdir(path.join(b.cache, ".staging", batch)), []);
  assert.equal(await exists(path.join(b.root, "escape.svg")), false);
});

test("a commit with a bad manifest moves nothing and the batch stays open", async () => {
  const { batch } = await (await call("/export/batch")).json();
  await call(`/export/batch/${batch}/files`, { files: filesOf(comp(1), 1) });
  const bad = await call(`/export/batch/${batch}/commit`, { manifest: { format: "division-manifest@1" } });
  assert.equal(bad.status, 400);
  assert.equal(await exists(path.join(b.cache, "assets")), false);
  const good = await call(`/export/batch/${batch}/commit`, { manifest: manifest({ count: 1, components: [comp(1)] }) });
  assert.equal(good.status, 200);
});

test("each chunk is held to the size limit, not the whole export", async () => {
  await b.close();
  b = await startBridge({ maxBytes: 4096 });
  const { batch } = await (await call("/export/batch")).json();
  const big = "x".repeat(3000);
  for (let i = 1; i <= 3; i++) {
    const res = await call(`/export/batch/${batch}/files`, { files: [{ path: `assets/c/${i}.svg`, encoding: "utf8", data: big }] });
    assert.equal(res.status, 200);
  }
  const tooBig = await call(`/export/batch/${batch}/files`, { files: [{ path: "assets/c/4.svg", encoding: "utf8", data: big + big }] });
  assert.equal(tooBig.status, 413);
});
