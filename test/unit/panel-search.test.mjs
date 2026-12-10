import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPanel } from "../support/panel.mjs";

const SETTINGS = "/Scripts/Division_assets/settings.json";
const CACHE = "/fake-home/tester/cache";

const seg = (id, sel, size) => ({
  id, name: "Segmented Control", set: "Segmented Control", variant: { "Selected Segment": sel, Size: size },
  page: "Segmented Control", thumb: `assets/s${id}.png`, svg: `assets/s${id}.svg`,
});
const btn = (id, Size, State) => ({ id, name: "Button", set: "Button", variant: { Size, State }, page: "Button", thumb: `assets/b${id}.png`, svg: `assets/b${id}.svg` });
const LIB = [seg("1", "1", "Medium"), seg("2", "2", "Small"), btn("3", "Large", "Default"), btn("4", "Small", "Hover"),
  { id: "9", name: "Arrow", set: null, variant: null, page: "Icon", thumb: "assets/a.png", svg: "assets/a.svg" }];
const plain = (x) => JSON.parse(JSON.stringify(x));

function open() {
  const m = { format: "division-manifest@1", library: "Lib", version: 1, count: LIB.length, components: LIB };
  const p = loadPanel({ files: { [SETTINGS]: '{"cache":"~/cache"}', [CACHE + "/manifest.json"]: JSON.stringify(m) } });
  p.runTimers();
  return p;
}
const names = (cards) => plain(cards.map((c) => c.name));

test("parseQuery splits words and property=value pairs", () => {
  const p = loadPanel();
  assert.deepEqual(plain(p.parseQuery("  Button  size=Large state:hover ")), {
    words: ["button"], props: [{ key: "size", value: "large" }, { key: "state", value: "hover" }],
  });
  assert.deepEqual(plain(p.parseQuery("")), { words: [], props: [] });
});

test("every word must match, anywhere in name, page, property names or values", () => {
  const p = loadPanel();
  const cards = p.groupBySet(LIB);
  assert.deepEqual(names(p.matching(cards, "button large")), ["Button"]);
  assert.deepEqual(names(p.matching(cards, "button medium")), []);
  assert.deepEqual(names(p.matching(cards, "small")), ["Segmented Control", "Button"]);
  assert.deepEqual(names(p.matching(cards, "icon")), ["Arrow"]);
  assert.deepEqual(names(p.matching(cards, "segment")), ["Segmented Control"]);
});

test("property=value only matches that property", () => {
  const p = loadPanel();
  const cards = p.groupBySet(LIB);
  assert.deepEqual(names(p.matching(cards, "size=small")), ["Segmented Control", "Button"]);
  assert.deepEqual(names(p.matching(cards, "state=small")), []);
  // Property names with spaces: part of the name is enough, value is a prefix.
  assert.deepEqual(names(p.matching(cards, "segment=2")), ["Segmented Control"]);
  assert.deepEqual(names(p.matching(cards, "state=hov")), ["Button"]);
});

test("the page filter narrows to one page, and works with search", () => {
  const p = loadPanel();
  const cards = p.groupBySet(LIB);
  assert.deepEqual(names(p.matching(cards, "", "Icon")), ["Arrow"]);
  assert.deepEqual(names(p.matching(cards, "small", "Button")), ["Button"]);
  assert.deepEqual(plain(p.pagesOf(LIB)), ["Segmented Control", "Button", "Icon"]);
});

test("firstMatch finds the variant a search is about", () => {
  const p = loadPanel();
  const [, buttons] = p.groupBySet(LIB);
  assert.equal(p.firstMatch(buttons, p.parseQuery("hover")).id, "4");
  assert.equal(p.firstMatch(buttons, p.parseQuery("medium")), null);
});

test("the page dropdown lists All pages then each page, and filters the grid", () => {
  const p = open();
  assert.deepEqual(plain(p.pageDrop.entries), ["All pages", "Segmented Control", "Button", "Icon"]);
  assert.equal(p.grid.items.length, 3);
  p.pageDrop.setText("Icon");
  p.pageDrop.onValueChanged();
  p.runTimers();
  assert.equal(p.grid.items.length, 1);
});

test("opening a set found by a property search selects the matching variant", () => {
  const p = open();
  p.search.getText = () => "state=hover";
  p.render();
  p.runTimers();
  const grid = p.grid;
  assert.equal(grid.items.length, 1);
  const thumb = p.widgets.filter((w) => w.kind === "ImageButton").at(-1);
  assert.equal(thumb.arg, CACHE + "/assets/b4.png", "the card shows the Hover variant");
  thumb.onClick();
  assert.equal(p.pickVariant.id, "4");
  assert.equal(p.pickDrops.State.getText(), "Hover");
});
