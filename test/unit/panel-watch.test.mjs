// Issue #56: notice a newer export while the panel is open.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPanel } from "../support/panel.mjs";

const SETTINGS = "/Scripts/Division_assets/settings.json";
const CACHE = "/fake-home/tester/cache";
const MANIFEST = CACHE + "/manifest.json";
const comp = { id: "1:1", name: "Dot", set: null, variant: null, page: "P", thumb: "assets/d.png", svg: "assets/d.svg" };
const lib = (version) => JSON.stringify({ format: "division-manifest@1", library: "Lib", version, count: 1, components: [comp] });
const statusText = (p) => p.widgets.filter((w) => w.kind === "Label").map((l) => l.text).find((t) => /shown|Refresh|Loaded|up to date/.test(t)) || "";

function open(version) {
  const files = { [SETTINGS]: '{"cache":"~/cache"}' };
  if (version) files[MANIFEST] = lib(version);
  const p = loadPanel({ files, mtimes: { [MANIFEST]: 100 } });
  p.runTimers();
  return p;
}
function exportVersion(p, version, time) {
  p.files[MANIFEST] = lib(version);
  p.mtimes[MANIFEST] = time;
}

test("updateNote only speaks up for a newer version", () => {
  const p = loadPanel();
  assert.equal(p.updateNote(7, 0), "");
  assert.equal(p.updateNote(7, 7), "");
  assert.equal(p.updateNote(7, 6), "");
  assert.equal(p.updateNote(0, 3), "");
  assert.equal(p.updateNote(7, 8), "Figma exported v8. Click Refresh to load it.");
});

test("the watcher runs while the panel is open and stops when it closes", () => {
  const p = open(1);
  assert.ok(p.watcherRunning());
  p.ui.onClose();
  assert.ok(!p.watcherRunning());
});

test("a newer export shows a note without rebuilding the list", () => {
  const p = open(1);
  const grid = p.grid;
  exportVersion(p, 2, 200);
  p.runWatcher();
  assert.equal(statusText(p), "Figma exported v2. Click Refresh to load it.");
  assert.equal(p.grid, grid, "the list was not rebuilt");
  assert.equal(p.loadedVersion, 1);
});

test("nothing is read again while the modified time stays the same", () => {
  const p = open(1);
  p.files[MANIFEST] = lib(5); // same time: the watcher doesn't look inside
  p.runWatcher();
  assert.equal(p.newerVersion, 0);
});

test("a rewrite of the same version shows no note", () => {
  const p = open(3);
  exportVersion(p, 3, 300);
  p.runWatcher();
  assert.equal(p.newerVersion, 0);
  assert.match(statusText(p), /shown/);
});

test("a half-written manifest is ignored until it changes again", () => {
  const p = open(1);
  p.files[MANIFEST] = '{"format":"division-man';
  p.mtimes[MANIFEST] = 150;
  p.runWatcher();
  assert.equal(p.newerVersion, 0);
  exportVersion(p, 2, 160);
  p.runWatcher();
  assert.equal(p.newerVersion, 2);
});

test("Refresh loads the new version and clears the note", () => {
  const p = open(1);
  exportVersion(p, 2, 200);
  p.runWatcher();
  p.refresh();
  p.runTimers();
  assert.equal(p.loadedVersion, 2);
  assert.equal(p.newerVersion, 0);
  assert.match(statusText(p), /Updated library from v1 to v2/);
  p.runWatcher(); // same time as the load: no note comes back
  assert.equal(p.newerVersion, 0);
});

test("with no library yet, the first export loads by itself", () => {
  const p = open(0);
  assert.equal(p.manifest, null);
  exportVersion(p, 1, 500);
  p.runWatcher();
  p.runTimers();
  assert.equal(p.loadedVersion, 1);
});

test("an open card keeps its picks when a newer export arrives", () => {
  const p = open(1);
  const thumb = p.widgets.find((w) => w.kind === "ImageButton");
  thumb.onClick();
  const opened = p.openEntry;
  assert.ok(opened);
  exportVersion(p, 2, 200);
  p.runWatcher();
  assert.equal(p.openEntry, opened);
});
