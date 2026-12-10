// Issue #60: the fidelity harness's own pieces.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readPng, writePng, overWhite, compareImages, shrink, soften, inkDifference } from "../../scripts/fidelity/compare.mjs";
import { panelHelpers, cavalryScript } from "../../scripts/fidelity/make-cavalry-script.mjs";

const img = (w, h, fill) => ({ width: w, height: h, data: Buffer.alloc(w * h * 4).fill(0).map((_, i) => fill(Math.floor(i / 4) % w, Math.floor(i / 4 / w), i % 4)) });

test("writePng and readPng round-trip", () => {
  const a = img(5, 3, (x, y, c) => (c === 3 ? 255 : (x * 40 + y * 7 + c * 20) & 255));
  const b = readPng(writePng(a));
  assert.equal(b.width, 5);
  assert.equal(b.height, 3);
  assert.deepEqual([...b.data], [...a.data]);
});

test("readPng reads a real Figma thumbnail from the fixtures", () => {
  const m = JSON.parse(readFileSync(new URL("../../fixtures/library-basic/manifest.json", import.meta.url), "utf8"));
  const png = readPng(readFileSync(new URL("../../fixtures/library-basic/" + m.components[0].thumb, import.meta.url)));
  assert.ok(png.width > 0 && png.height > 0);
  assert.equal(png.data.length, png.width * png.height * 4);
});

test("overWhite lays a transparent picture over white", () => {
  const clear = img(1, 1, () => 0);
  assert.deepEqual([...overWhite(clear).data], [255, 255, 255, 255]);
});

test("compareImages forgives a one-pixel shift and catches a real difference", () => {
  const dot = (cx) => img(20, 20, (x, y, c) => (c === 3 ? 255 : x >= cx && x < cx + 4 && y >= 8 && y < 12 ? 0 : 255));
  assert.equal(compareImages(dot(8), dot(9)).share, 0);
  assert.ok(compareImages(dot(2), dot(12)).share > 0.05);
});

test("the generated Cavalry script carries the panel's own import helpers", () => {
  const helpers = panelHelpers(readFileSync(new URL("../../cavalry-panel/Division.js", import.meta.url), "utf8"));
  for (const f of ["attrOf", "hoistTextPositions", "drawShadows", "blurShadows"]) assert.match(helpers, new RegExp("function " + f + "\\("));
  const script = cavalryScript({ helpers, cache: "/c", out: "/o", comp: "compNode#9", items: [{ n: 0, id: "1:1", label: "A", svg: "a.svg" }] });
  assert.match(script, /var COMP = "compNode#9";/);
  assert.doesNotThrow(() => new Function(script));
});

test("shrink averages pixels down to the size asked for", () => {
  const checker = img(4, 4, (x, y, c) => (c === 3 ? 255 : (x + y) % 2 ? 0 : 255));
  const small = shrink(checker, 2, 2);
  assert.equal(small.width, 2);
  assert.deepEqual([...small.data.subarray(0, 4)], [128, 128, 128, 255]);
  assert.equal(shrink(checker, 8, 8), checker, "never enlarges");
});

test("soften blurs colour but keeps size and alpha", () => {
  const dot = img(3, 3, (x, y, c) => (c === 3 ? 200 : x === 1 && y === 1 ? 0 : 255));
  const s = soften(dot);
  assert.equal(s.width, 3);
  assert.ok(s.data[(1 * 3 + 1) * 4] > 0 && s.data[(1 * 3 + 1) * 4] < 255);
  assert.equal(s.data[3], 200);
});

test("inkDifference notices a heavier picture but not a shifted one", () => {
  const line = (x0, wdt) => img(20, 20, (x, y, c) => (c === 3 ? 255 : x >= x0 && x < x0 + wdt ? 0 : 255));
  assert.equal(inkDifference(line(5, 2), line(6, 2)), 0);
  assert.ok(inkDifference(line(5, 2), line(5, 4)) > 20);
});
