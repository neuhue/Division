import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPanel } from "../support/panel.mjs";

const SETTINGS = "/Scripts/Division_assets/settings.json";
const CACHE = "/fake-home/tester/cache";
const btn = (id, Size) => ({ id, name: "Button", set: "Button", variant: { Size }, page: "Button", thumb: `assets/b${id}.png`, svg: `assets/b${id}.svg` });
const LIB = [btn("1", "Small"), btn("2", "Large"),
  { id: "9", name: "Arrow", set: null, variant: null, page: "Icon", thumb: "assets/a.png", svg: "assets/a.svg" }];
const FILES = {
  [SETTINGS]: '{"cache":"~/cache"}',
  [CACHE + "/manifest.json"]: JSON.stringify({ format: "division-manifest@1", library: "Lib", version: 1, count: 3, components: LIB }),
};
const plain = (x) => JSON.parse(JSON.stringify(x));

function open(prefs = {}) {
  const p = loadPanel({ files: FILES, prefs });
  p.runTimers();
  return p;
}

test("cleanPrefs keeps good values and drops anything else", () => {
  const p = loadPanel();
  assert.deepEqual(plain(p.cleanPrefs(null)), { query: "", page: "", picks: {} });
  assert.deepEqual(plain(p.cleanPrefs("junk")), { query: "", page: "", picks: {} });
  assert.deepEqual(plain(p.cleanPrefs({ query: 5, page: "Icon", picks: { a: "1", b: 2 }, extra: true })),
    { query: "", page: "Icon", picks: { a: "1" } });
});

test("a first run saves nothing until the user changes something", () => {
  const p = open();
  assert.deepEqual(plain(p.prefStore), {});
});

test("search and page are saved as they change, and come back next time", () => {
  const store = {};
  const p = open(store);
  p.search.setText("arrow");
  p.render();
  p.pageDrop.setText("Icon");
  p.pageDrop.onValueChanged();
  assert.deepEqual(plain(store["division.panel"]), { query: "arrow", page: "Icon", picks: {} });

  const again = open(store);
  assert.equal(again.search.getText(), "arrow");
  assert.equal(again.pageDrop.getText(), "Icon");
  assert.equal(again.grid.items.length, 1);
});

test("the variant chosen in a set is remembered and shown next time", () => {
  const store = {};
  const p = open(store);
  p.widgets.filter((w) => w.kind === "ImageButton")[0].onClick();
  p.pickDrops.Size.setText("Large");
  p.pickDrops.Size.onValueChanged();
  assert.equal(store["division.panel"].picks["set:Button/Button"], "2");

  const again = open(store);
  const face = again.widgets.filter((w) => w.kind === "ImageButton")[0];
  assert.equal(face.arg, CACHE + "/assets/b2.png", "the card shows the remembered variant");
  face.onClick();
  assert.equal(again.pickVariant.id, "2");
});

test("a saved page or variant that no longer exists is ignored", () => {
  const p = open({ "division.panel": { query: "", page: "Gone", picks: { "set:Button/Button": "404" } } });
  assert.equal(p.pageDrop.getText(), "All pages");
  assert.equal(p.grid.items.length, 2);
  p.widgets.filter((w) => w.kind === "ImageButton")[0].onClick();
  assert.equal(p.pickVariant.id, "1");
});
