import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, stat, mkdir, symlink, access } from "node:fs/promises";
import path from "node:path";
import { startBridge, manifest } from "../support/bridge.mjs";

let b;
beforeEach(async () => { b = await startBridge(); });
afterEach(async () => { await b.close(); });

const exists = (p) => access(p).then(() => true, () => false);

async function listAll(dir) {
  if (!(await exists(dir))) return [];
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (e.isFile()) out.push(path.relative(dir, path.join(e.parentPath ?? e.path, e.name)).split(path.sep).join("/"));
  }
  return out.sort();
}

const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><circle cx="4" cy="4" r="4"/></svg>';
const png = Buffer.from("89504e470d0a1a0a", "hex"); // PNG signature is enough for a byte check

function exportBody(m = manifest()) {
  return {
    manifest: m,
    files: [
      { path: "assets/components/dot-1_1.svg", encoding: "utf8", data: svg },
      { path: "assets/components/dot-1_1.png", encoding: "base64", data: png.toString("base64") },
    ],
  };
}

test("health reports ok and the cache folder", async () => {
  const res = await fetch(`${b.url}/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, tokenOk: false, cache: b.cache });
});

test("unknown routes are 404", async () => {
  assert.equal((await fetch(`${b.url}/nope`)).status, 404);
  assert.equal((await fetch(`${b.url}/export`)).status, 404); // GET, not POST
});

test("export writes assets, history and manifest", async () => {
  const res = await b.post(exportBody());
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, version: 1, written: 2, removed: 0 });

  assert.deepEqual(await listAll(b.cache), [
    "assets/components/dot-1_1.png",
    "assets/components/dot-1_1.svg",
    "history/manifest-v1.json",
    "manifest.json",
  ]);
  assert.equal(await readFile(path.join(b.cache, "assets/components/dot-1_1.svg"), "utf8"), svg);
  assert.deepEqual(await readFile(path.join(b.cache, "assets/components/dot-1_1.png")), png);
  const written = JSON.parse(await readFile(path.join(b.cache, "manifest.json"), "utf8"));
  assert.deepEqual(written, manifest());
  assert.equal(await readFile(path.join(b.cache, "history/manifest-v1.json"), "utf8"),
    await readFile(path.join(b.cache, "manifest.json"), "utf8"));
});

test("manifest.json is written after every asset (atomic ordering)", async () => {
  await b.post(exportBody());
  const m = await stat(path.join(b.cache, "manifest.json"), { bigint: true });
  for (const f of ["assets/components/dot-1_1.svg", "assets/components/dot-1_1.png", "history/manifest-v1.json"]) {
    const s = await stat(path.join(b.cache, f), { bigint: true });
    assert.ok(m.mtimeNs >= s.mtimeNs, `${f} is newer than manifest.json`);
  }
});

test("no .tmp files are left behind", async () => {
  await b.post(exportBody());
  assert.deepEqual((await listAll(b.cache)).filter((f) => f.endsWith(".tmp")), []);
});

test("a second export keeps the earlier version in history", async () => {
  await b.post(exportBody(manifest({ version: 1 })));
  await b.post(exportBody(manifest({ version: 2 })));
  const history = await listAll(path.join(b.cache, "history"));
  assert.deepEqual(history, ["manifest-v1.json", "manifest-v2.json"]);
  assert.equal(JSON.parse(await readFile(path.join(b.cache, "manifest.json"), "utf8")).version, 2);
});

test("wrong manifest format is rejected and nothing is written", async () => {
  const res = await b.post(exportBody(manifest({ format: "division-manifest@99" })));
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /Unknown manifest format/);
  assert.deepEqual(await listAll(b.cache), []);
});

test("missing manifest is rejected", async () => {
  const res = await b.post({ files: [] });
  assert.equal(res.status, 400);
});

test("invalid JSON is rejected", async () => {
  const res = await b.post("{not json");
  assert.equal(res.status, 400);
});

test("a path that leaves the cache is rejected and nothing is written", async () => {
  const body = exportBody();
  body.files.push({ path: "../escaped.txt", encoding: "utf8", data: "x" });
  const res = await b.post(body);
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /outside cache/);
  assert.deepEqual(await listAll(b.cache), []);
  assert.equal(await exists(path.join(b.root, "escaped.txt")), false);
});

test("an absolute path is rejected", async () => {
  const body = exportBody();
  body.files = [{ path: path.join(b.root, "abs.txt"), encoding: "utf8", data: "x" }];
  const res = await b.post(body);
  assert.equal(res.status, 400);
  assert.equal(await exists(path.join(b.root, "abs.txt")), false);
});

test("a symlink inside the cache can't be used to write outside it", async () => {
  const outside = path.join(b.root, "outside");
  await mkdir(outside, { recursive: true });
  await mkdir(b.cache, { recursive: true });
  await symlink(outside, path.join(b.cache, "assets"));

  const res = await b.post(exportBody());
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /through a link/);
  assert.deepEqual(await listAll(outside), []);
  assert.equal(await exists(path.join(b.cache, "manifest.json")), false);
});

test("a manifest that breaks the schema is rejected and nothing is written", async () => {
  const m = manifest();
  m.components[0].hash = "not-a-hash";
  const res = await b.post(exportBody(m));
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /schema.*components\[0\]\.hash/);
  assert.deepEqual(await listAll(b.cache), []);
});
