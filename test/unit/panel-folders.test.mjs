import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPanel } from "../support/panel.mjs";

const SETTINGS = "/Scripts/Division_assets/settings.json";
const CACHE = "/fake-home/tester/cache";
const icon = (id, leaf, page = "Icon") => ({ id, name: "Icon / " + leaf, set: null, variant: null, page, thumb: `assets/i${id}.png`, svg: `assets/i${id}.svg` });
const ICONS = [icon("1", "Arrow Right"), icon("2", "Camera"), icon("3", "Upload")];
const BUTTON = { id: "9", name: "Button", set: "Button", variant: { Size: "Small" }, page: "Button", thumb: "assets/b.png", svg: "assets/b.svg" };
const plain = (x) => JSON.parse(JSON.stringify(x));

function open(components, prefs = {}) {
  const m = { format: "division-manifest@1", library: "Lib", version: 6, count: components.length, components };
  const p = loadPanel({ files: { [SETTINGS]: '{"cache":"~/cache"}', [CACHE + "/manifest.json"]: JSON.stringify(m) }, prefs });
  p.runTimers();
  return p;
}

test("splitFolder finds the folder and the name", () => {
  const p = loadPanel();
  assert.deepEqual(plain(p.splitFolder("Icon / Arrow Right")), { folder: "Icon", leaf: "Arrow Right" });
  assert.deepEqual(plain(p.splitFolder("Icons/Nav/Back")), { folder: "Icons/Nav", leaf: "Back" });
  assert.equal(p.splitFolder("Button"), null);
  assert.equal(p.splitFolder("Odd /"), null);
});

test("icons in one folder become one card with an Icon property", () => {
  const p = loadPanel();
  const cards = p.groupBySet([...ICONS, BUTTON]);
  assert.deepEqual(plain(cards.map((c) => [c.name, c.variants.length])), [["Icon", 3], ["Button", 1]]);
  assert.deepEqual(plain(cards[0].props), { Icon: ["Arrow Right", "Camera", "Upload"] });
  assert.equal(p.isSet(cards[0]), true);
  assert.equal(p.labelFor(cards[0].variants[1]), "Icon / Camera");
  assert.equal(ICONS[1].name, "Icon / Camera", "the manifest's own objects are untouched");
  assert.match(p.cardText(cards[0]).tip, /Icon: 3 components/);
});

test("nested folders name the property after the last part", () => {
  const p = loadPanel();
  const cards = p.groupBySet([
    { id: "1", name: "Icons / Nav / Back", set: null, variant: null, page: "P" },
    { id: "2", name: "Icons / Nav / Next", set: null, variant: null, page: "P" },
  ]);
  assert.equal(cards[0].name, "Icons / Nav");
  assert.deepEqual(plain(cards[0].props), { Nav: ["Back", "Next"] });
});

test("a lone folder item, or the same folder on another page, stays apart", () => {
  const p = loadPanel();
  const cards = p.groupBySet([icon("1", "Arrow Right"), icon("2", "Camera", "Other"), icon("3", "Upload", "Other")]);
  assert.deepEqual(plain(cards.map((c) => [c.name, c.variants.length])), [["Icon / Arrow Right", 1], ["Icon", 2]]);
  assert.equal(p.isSet(cards[0]), false);
});

test("search finds icons by name or by icon=…, and the picker opens on the match", () => {
  const p = loadPanel();
  const cards = p.groupBySet(ICONS);
  assert.equal(p.matching(cards, "camera").length, 1);
  assert.equal(p.matching(cards, "icon=upl").length, 1);
  assert.equal(p.firstMatch(cards[0], p.parseQuery("icon=upl")).id, "3");
});

test("clicking the Icon card opens the picker; choosing an icon is remembered", () => {
  const store = {};
  const p = open([...ICONS, BUTTON], store);
  assert.equal(p.grid.items.length, 2);
  p.widgets.filter((w) => w.kind === "ImageButton")[0].onClick();
  assert.deepEqual(Object.keys(p.pickDrops), ["Icon"]);
  p.pickDrops.Icon.setText("Camera");
  p.pickDrops.Icon.onValueChanged();
  assert.equal(p.pickVariant.id, "2");
  assert.equal(p.pickVariant.svg, "assets/i2.svg");
  assert.equal(store["division.panel"].picks["folder:Icon/Icon"], "2");
});
