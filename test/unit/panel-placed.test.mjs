// Issue #57: a read-only note when placed components have a newer design.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPanel } from "../support/panel.mjs";

const comp = (id, name, hash, changedInVersion, extra = {}) => ({
  id, key: "k" + id, name, set: null, variant: null, page: "P", hash, changedInVersion,
  svg: `assets/${id}.svg`, thumb: `assets/${id}.png`, ...extra,
});
const lib = { format: "division-manifest@1", library: "Fuyu", version: 9, components: [
  comp("1", "Badge", "aaaa0001", 3),
  comp("2", "Chip", "bbbb0002", 9),
  { ...comp("3", "Button", "cccc0003", 8), set: "Button", variant: { Size: "Large" } },
] };

test("placedRecord notes the library, version, ids and hash", () => {
  const p = loadPanel();
  assert.deepEqual({ ...p.placedRecord(lib.components[0], lib) },
    { library: "Fuyu", version: 9, id: "1", key: "k1", hash: "aaaa0001", label: "Badge" });
});

test("recordFromName reads groups placed before records existed", () => {
  const p = loadPanel();
  assert.deepEqual({ ...p.recordFromName("Button / Large  (v7)") }, { version: 7, label: "Button / Large" });
  assert.equal(p.recordFromName("Button / Large"), null);
  assert.equal(p.recordFromName("My group (v2) copy"), null);
});

test("comparePlaced uses the hash when there is one", () => {
  const p = loadPanel();
  const r = p.comparePlaced([
    { library: "Fuyu", version: 2, key: "k1", hash: "aaaa0001", label: "Badge" }, // older version, same design
    { library: "Fuyu", version: 8, key: "k2", hash: "old00002", label: "Chip" },  // design changed
  ], lib);
  assert.deepEqual([...r.changed], ["Chip"]);
  assert.deepEqual([...r.gone], []);
});

test("comparePlaced falls back to changedInVersion for name-only copies", () => {
  const p = loadPanel();
  const r = p.comparePlaced([
    { version: 7, label: "Button / Large" }, // changed in v8, placed from v7
    { version: 8, label: "Button / Large" }, // placed from v8: current
    { version: 5, label: "Badge" },          // changed in v3: current
  ], lib);
  assert.deepEqual([...r.changed], ["Button / Large"]);
});

test("comparePlaced reports components no longer in the library and skips other libraries", () => {
  const p = loadPanel();
  const r = p.comparePlaced([
    { library: "Fuyu", version: 4, key: "gone", id: "99:1", hash: "dddd0004", label: "Old Card" },
    { library: "Other", version: 1, key: "x", hash: "eeee0005", label: "Theirs" },
  ], lib);
  assert.deepEqual([...r.gone], ["Old Card"]);
  assert.deepEqual([...r.changed], []);
});

test("placedNote and placedTip say it plainly, and nothing when all is current", () => {
  const p = loadPanel();
  assert.equal(p.placedNote({ changed: [], gone: [] }), "");
  assert.equal(p.placedTip({ changed: [], gone: [] }), "");
  assert.equal(p.placedNote({ changed: ["A"], gone: [] }), "1 placed component has a newer design in Figma.");
  assert.equal(p.placedNote({ changed: ["A", "B"], gone: ["C"] }),
    "2 placed components have a newer design in Figma. 1 placed component is no longer in the library.");
  assert.match(p.placedTip({ changed: ["A", "B"], gone: [] }), /Newer in Figma: A, B\nYour copies are unchanged/);
});

test("the panel finds placed copies anywhere in the comp, reads them and changes nothing", () => {
  const SETTINGS = "/Scripts/Division_assets/settings.json";
  const CACHE = "/fake-home/tester/cache";
  const scene = {
    comp: ["g1", "folder"],
    layers: {
      g1: { name: "Chip  (v8)", type: "group", children: ["inner"], data: { division: { library: "Fuyu", version: 8, key: "k2", hash: "old00002", label: "Chip" } } },
      inner: { name: "Chip  (v1)", type: "group", children: [] }, // inside a placed copy: not looked at
      folder: { name: "My layout", type: "group", children: ["g2", "rect"] },
      g2: { name: "Button / Large  (v7)", type: "group", children: [] },
      rect: { name: "Rectangle", type: "rectangle", children: [] },
    },
  };
  const p = loadPanel({ scene, files: { [SETTINGS]: '{"cache":"~/cache"}', [CACHE + "/manifest.json"]: JSON.stringify(lib) } });
  p.runTimers();
  const label = p.placedLabel;
  assert.equal(label.text, "2 placed components have a newer design in Figma.");
  assert.equal(label.hidden, false);
  assert.equal(scene.writes, undefined, "nothing in the comp was changed");
});
