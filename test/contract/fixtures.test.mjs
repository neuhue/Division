// Every fixture must look exactly like real exporter output.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadExporter, assetBase } from "../support/exporter.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "fixtures");
const ex = loadExporter();
const fixtures = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);

test("there is at least one fixture", () => assert.ok(fixtures.includes("library-basic")));

for (const name of fixtures) {
  const dir = path.join(root, name);
  const m = JSON.parse(readFileSync(path.join(dir, "manifest.json"), "utf8"));

  test(`${name}: count matches components`, () => assert.equal(m.count, m.components.length));

  test(`${name}: ids are unique`, () => {
    const ids = m.components.map((c) => c.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  for (const c of m.components) {
    const label = `${name}: ${c.name}${c.variant ? " " + JSON.stringify(c.variant) : ""}`;

    test(`${label}: asset files exist`, () => {
      assert.ok(existsSync(path.join(dir, c.svg)), c.svg);
      assert.ok(existsSync(path.join(dir, c.thumb)), c.thumb);
    });

    test(`${label}: paths match the exporter's naming`, () => {
      const nodeName = c.variant ? Object.entries(c.variant).map(([k, v]) => `${k}=${v}`).join(", ") : c.name;
      const base = assetBase(ex, { page: c.page, name: c.name, set: c.set, nodeName, id: c.id });
      assert.equal(c.svg, `assets/${base}.svg`);
      assert.equal(c.thumb, `assets/${base}.png`);
    });

    test(`${label}: hash is the exporter's hash of the SVG`, () => {
      assert.equal(c.hash, ex.hash(readFileSync(path.join(dir, c.svg), "utf8")));
    });

    test(`${label}: thumbnail is a PNG`, () => {
      const head = readFileSync(path.join(dir, c.thumb)).subarray(0, 8).toString("hex");
      assert.equal(head, "89504e470d0a1a0a");
    });
  }

  test(`${name}: no stray files`, () => {
    const listed = new Set(["manifest.json", ...m.components.flatMap((c) => [c.svg, c.thumb])]);
    const onDisk = readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => path.relative(dir, path.join(e.parentPath ?? e.path, e.name)).split(path.sep).join("/"));
    assert.deepEqual(onDisk.filter((f) => !listed.has(f)), []);
  });
}
