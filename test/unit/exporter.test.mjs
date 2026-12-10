import { test } from "node:test";
import assert from "node:assert/strict";
import { loadExporter } from "../support/exporter.mjs";

const ex = loadExporter();

test("slug lowercases and dashes", () => {
  assert.equal(ex.slug("Size=Large, State=Default"), "size-large-state-default");
  assert.equal(ex.slug("  Icons / Arrow  "), "icons-arrow");
  assert.equal(ex.slug("!!!"), "item");
});

test("hash is stable 8-char hex (FNV-1a)", () => {
  assert.equal(ex.hash(""), "811c9dc5");
  assert.match(ex.hash("<svg/>"), /^[0-9a-f]{8}$/);
  assert.equal(ex.hash("a"), ex.hash("a"));
  assert.notEqual(ex.hash("a"), ex.hash("b"));
});

test("variantProps parses Figma variant names", () => {
  assert.deepEqual({ ...ex.variantProps({ name: "Size=Large, State=Hover" }) }, { Size: "Large", State: "Hover" });
  assert.deepEqual({ ...ex.variantProps({ name: "Weird" }) }, {});
});

test("isPrivate skips _ and . names", () => {
  assert.equal(ex.isPrivate("_Base"), true);
  assert.equal(ex.isPrivate(".hidden"), true);
  assert.equal(ex.isPrivate("Button"), false);
});

// ---- planExport: the version only goes up when something changed ----

function entry(id, overrides = {}) {
  return {
    id, key: "k" + id, name: "Dot " + id, set: null, variant: null, page: "Components",
    svg: `assets/components/dot-${id}.svg`, thumb: `assets/components/dot-${id}.png`,
    width: 8, height: 8, hash: "0000000" + id, ...overrides,
  };
}
const plain = (v) => JSON.parse(JSON.stringify(v)); // vm objects → this realm

test("planExport: first export is version 1 and sends everything", () => {
  const p = ex.planExport({ version: 0, hashes: {}, sigs: {} }, [entry("1"), entry("2")], false);
  assert.equal(p.version, 1);
  assert.equal(p.send, true);
  assert.deepEqual(plain(p.sendFilesFor), ["1", "2"]);
  assert.deepEqual(plain(p.state.changedIn), { 1: 1, 2: 1 });
});

test("planExport: nothing changed keeps the version and sends nothing", () => {
  const first = ex.planExport(null, [entry("1"), entry("2")], false);
  const again = ex.planExport(first.state, [entry("1"), entry("2")], false);
  assert.equal(again.version, 1);
  assert.equal(again.changed, false);
  assert.equal(again.send, false);
  assert.deepEqual(plain(again.sendFilesFor), []);
});

test("planExport: one visual change bumps by one and sends only that one", () => {
  const first = ex.planExport(null, [entry("1"), entry("2")], false);
  const next = ex.planExport(first.state, [entry("1"), entry("2", { hash: "abcdef12" })], false);
  assert.equal(next.version, 2);
  assert.deepEqual(plain(next.sendFilesFor), ["2"]);
  assert.deepEqual(plain(next.state.changedIn), { 1: 1, 2: 2 });
});

test("planExport: a rename with an identical SVG still counts and re-sends files", () => {
  const first = ex.planExport(null, [entry("1")], false);
  const renamed = entry("1", { name: "Circle", svg: "assets/components/circle-1.svg", thumb: "assets/components/circle-1.png" });
  const next = ex.planExport(first.state, [renamed], false);
  assert.equal(next.version, 2);
  assert.deepEqual(plain(next.sendFilesFor), ["1"]);
});

test("planExport: a resize or page move counts as a change", () => {
  const first = ex.planExport(null, [entry("1")], false);
  assert.equal(ex.planExport(first.state, [entry("1", { width: 9 })], false).version, 2);
  assert.equal(ex.planExport(first.state, [entry("1", { page: "Other" })], false).version, 2);
});

test("planExport: a removed component bumps the version but sends no files", () => {
  const first = ex.planExport(null, [entry("1"), entry("2")], false);
  const next = ex.planExport(first.state, [entry("1")], false);
  assert.equal(next.version, 2);
  assert.equal(next.send, true);
  assert.deepEqual(plain(next.removed), ["2"]);
  assert.deepEqual(plain(next.sendFilesFor), []);
});

test("planExport: force re-sends every file without bumping when nothing changed", () => {
  const first = ex.planExport(null, [entry("1"), entry("2")], false);
  const forced = ex.planExport(first.state, [entry("1"), entry("2")], true);
  assert.equal(forced.version, 1);
  assert.equal(forced.changed, false);
  assert.equal(forced.send, true);
  assert.deepEqual(plain(forced.sendFilesFor), ["1", "2"]);
});

test("planExport: state saved before M2 (no signatures) bumps once, then settles", () => {
  const old = { version: 7, hashes: { 1: entry("1").hash }, changedIn: { 1: 3 } };
  const upgraded = ex.planExport(old, [entry("1")], false);
  assert.equal(upgraded.version, 8);
  assert.deepEqual(plain(upgraded.sendFilesFor), ["1"]); // can't rule out a moved file
  assert.equal(upgraded.state.changedIn["1"], 3); // still last changed in v3
  assert.equal(ex.planExport(upgraded.state, [entry("1")], false).send, false);
});

// ---- chunkFiles: big exports go in parts ----

test("chunkFiles keeps order and keeps each part under the limit", () => {
  const files = [1, 2, 3, 4, 5].map((i) => ({ path: `assets/${i}`, data: "x".repeat(90) })); // 98 chars each
  const parts = plain(ex.chunkFiles(files, 200));
  assert.deepEqual(parts.map((p) => p.map((f) => f.path)), [["assets/1", "assets/2"], ["assets/3", "assets/4"], ["assets/5"]]);
});

test("chunkFiles gives an oversized file a part of its own, and no empty parts", () => {
  const files = [{ path: "a", data: "x".repeat(10) }, { path: "b", data: "x".repeat(500) }, { path: "c", data: "x" }];
  assert.deepEqual(plain(ex.chunkFiles(files, 100)).map((p) => p.map((f) => f.path)), [["a"], ["b"], ["c"]]);
  assert.deepEqual(plain(ex.chunkFiles([], 100)), []);
});

test("planExport: a change in variables/styles, or switching them on or off, bumps the version", () => {
  const first = ex.planExport(null, [entry("1")], false, null);
  assert.equal(ex.planExport(first.state, [entry("1")], false, null).send, false);
  const on = ex.planExport(first.state, [entry("1")], false, "aaaaaaaa");
  assert.equal(on.version, 2);
  assert.deepEqual(plain(on.sendFilesFor), []); // components didn't change
  assert.equal(ex.planExport(on.state, [entry("1")], false, "aaaaaaaa").send, false);
  assert.equal(ex.planExport(on.state, [entry("1")], false, "bbbbbbbb").version, 3);
  assert.equal(ex.planExport(on.state, [entry("1")], false, null).version, 3); // switched off
});
