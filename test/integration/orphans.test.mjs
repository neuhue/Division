// When a component is renamed or deleted in Figma, its old files leave the cache.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readdir, writeFile, mkdir, symlink, readFile, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { startBridge, manifest } from "../support/bridge.mjs";

let b;
beforeEach(async () => { b = await startBridge(); });
afterEach(async () => { await b.close(); });

const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>';
const png = Buffer.from("89504e470d0a1a0a", "hex").toString("base64");

function comp(id, base) {
  return {
    id, key: "k" + id, name: base, set: null, variant: null, page: "Components",
    svg: `assets/components/${base}.svg`, thumb: `assets/components/${base}.png`,
    width: 8, height: 8, hash: "00000000", changedInVersion: 1,
  };
}
function body(version, comps, sendFor = comps) {
  return {
    manifest: manifest({ version, count: comps.length, components: comps }),
    files: sendFor.flatMap((c) => [
      { path: c.svg, encoding: "utf8", data: svg },
      { path: c.thumb, encoding: "base64", data: png },
    ]),
  };
}
const assets = async () => (await readdir(path.join(b.cache, "assets/components"))).sort();

test("a rename removes the old files after the new ones are in place", async () => {
  await b.post(body(1, [comp("1:1", "dot-1_1"), comp("1:2", "star-1_2")]));
  const renamed = comp("1:1", "circle-1_1");
  const res = await b.post(body(2, [renamed, comp("1:2", "star-1_2")], [renamed]));
  assert.deepEqual(await res.json(), { ok: true, version: 2, written: 2, removed: 2 });
  assert.deepEqual(await assets(), ["circle-1_1.png", "circle-1_1.svg", "star-1_2.png", "star-1_2.svg"]);
});

test("a deleted component's files are removed; unchanged ones stay", async () => {
  await b.post(body(1, [comp("1:1", "dot-1_1"), comp("1:2", "star-1_2")]));
  const res = await b.post(body(2, [comp("1:2", "star-1_2")], []));
  assert.equal((await res.json()).removed, 2);
  assert.deepEqual(await assets(), ["star-1_2.png", "star-1_2.svg"]);
});

test("files the previous manifest didn't name are never touched", async () => {
  await b.post(body(1, [comp("1:1", "dot-1_1")]));
  await writeFile(path.join(b.cache, "assets/components/notes.txt"), "mine");
  await b.post(body(2, [], []));
  assert.deepEqual(await assets(), ["notes.txt"]);
  // history is kept, even though it names files that are gone now
  assert.ok(JSON.parse(await readFile(path.join(b.cache, "history/manifest-v1.json"), "utf8")));
});

test("a previous manifest naming paths outside assets/ deletes nothing there", async () => {
  await b.post(body(1, [comp("1:1", "dot-1_1")]));
  // Tamper with the cached manifest so it names manifest.json and history.
  const tampered = manifest({ components: [{ ...comp("1:1", "x"), svg: "history/manifest-v1.json", thumb: "../evil.png" }] });
  await writeFile(path.join(b.cache, "manifest.json"), JSON.stringify(tampered));
  const res = await b.post(body(2, [comp("1:1", "dot-1_1")], []));
  assert.equal((await res.json()).removed, 0);
  assert.ok(await readFile(path.join(b.cache, "history/manifest-v1.json"), "utf8"));
});

test("orphan removal won't follow a symlink out of the cache", async () => {
  const outside = await mkdtemp(path.join(os.tmpdir(), "division-outside-"));
  try {
    await writeFile(path.join(outside, "keep.svg"), "precious");
    await mkdir(path.join(b.cache, "assets"), { recursive: true });
    await symlink(outside, path.join(b.cache, "assets/linked"));
    const linked = { ...comp("1:9", "x"), svg: "assets/linked/keep.svg", thumb: "assets/linked/keep.png" };
    await writeFile(path.join(b.cache, "manifest.json"), JSON.stringify(manifest({ components: [linked] })));
    const res = await b.post(body(2, [], []));
    assert.equal(res.status, 200); // the export itself succeeded
    const out = await res.json();
    assert.equal(out.removed, 0);
    assert.match(out.warnings.join(" "), /through a link/);
    assert.equal(await readFile(path.join(outside, "keep.svg"), "utf8"), "precious");
  } finally {
    await rm(outside, { recursive: true, force: true });
  }
});
