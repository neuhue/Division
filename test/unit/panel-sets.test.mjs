import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPanel } from "../support/panel.mjs";

const SETTINGS = "/Scripts/Division_assets/settings.json";
const CACHE = "/fake-home/tester/cache";

const v = (id, Size, State, page = "Buttons") => ({
  id, name: "Button", set: "Button", variant: { Size, State }, page, thumb: `assets/b${id}.png`, svg: `assets/b${id}.svg`,
});
const BUTTONS = [v("1", "Small", "Default"), v("2", "Small", "Hover"), v("3", "Large", "Default")];
const AVATAR = { id: "9", name: "Avatar", set: null, variant: null, page: "People", thumb: "assets/a.png", svg: "assets/a.svg" };

function open(components) {
  const m = { format: "division-manifest@1", library: "Lib", version: 1, count: components.length, components };
  const p = loadPanel({ files: { [SETTINGS]: '{"cache":"~/cache"}', [CACHE + "/manifest.json"]: JSON.stringify(m) } });
  p.runTimers();
  return p;
}
const plain = (x) => JSON.parse(JSON.stringify(x));

test("groupBySet makes one card per set and one per standalone component, in order", () => {
  const p = loadPanel();
  const cards = p.groupBySet([BUTTONS[0], AVATAR, BUTTONS[1], BUTTONS[2]]);
  assert.deepEqual(plain(cards.map((c) => [c.name, c.variants.length])), [["Button", 3], ["Avatar", 1]]);
  assert.deepEqual(plain(cards[0].props), { Size: ["Small", "Large"], State: ["Default", "Hover"] });
  assert.deepEqual(plain(cards[1].props), {});
  assert.equal(p.isSet(cards[0]), true);
  assert.equal(p.isSet(cards[1]), false);
});

test("sets with the same name on different pages stay apart", () => {
  const p = loadPanel();
  const cards = p.groupBySet([v("1", "Small", "Default", "A"), v("2", "Small", "Default", "B")]);
  assert.equal(cards.length, 2);
});

test("closestVariant prefers an exact match", () => {
  const p = loadPanel();
  assert.equal(p.closestVariant(BUTTONS, { Size: "Small", State: "Hover" }, "State").id, "2");
});

test("closestVariant keeps the value just chosen when there is no exact match", () => {
  const p = loadPanel();
  // Large + Hover doesn't exist: keep Large, so Large/Default.
  assert.equal(p.closestVariant(BUTTONS, { Size: "Large", State: "Hover" }, "Size").id, "3");
  // Hover chosen while Large: keep Hover, so Small/Hover.
  assert.equal(p.closestVariant(BUTTONS, { Size: "Large", State: "Hover" }, "State").id, "2");
});

test("cardText says how many variants a set has", () => {
  const p = loadPanel();
  const [set, one] = p.groupBySet([...BUTTONS, AVATAR]);
  assert.match(p.cardText(set).tip, /Button: 3 variants/);
  assert.match(p.cardText(set).tip, /choose a variant/);
  assert.match(p.cardText(one).tip, /Add to comp/);
});

test("clicking a set card opens the picker with a dropdown per property", () => {
  const p = open([...BUTTONS, AVATAR]);
  const grid = p.grid;
  assert.equal(grid.items.length, 2);
  const thumbs = p.widgets.filter((w) => w.kind === "ImageButton");
  thumbs[0].onClick();
  assert.ok(p.openEntry && !p.openEntry.drawer.hidden, "the card's dropdowns open under it");
  assert.deepEqual(Object.keys(p.pickDrops), ["Size", "State"]);
  assert.equal(p.pickVariant.id, "1");
  // Choose Large: Large/Default is picked and State follows.
  p.pickDrops.Size.setText("Large");
  p.pickDrops.Size.onValueChanged();
  assert.equal(p.pickVariant.id, "3");
  assert.equal(p.pickDrops.State.getText(), "Default");
  // "Add to comp" places the chosen variant.
  const placed = [];
  p.place = (c) => placed.push(c.id);
  p.openEntry.addBtn.onClick();
  assert.deepEqual(placed, ["3"]);
});

test("the status counts cards, not variants", () => {
  const p = open([...BUTTONS, AVATAR]);
  assert.match(p.status.text, /2 of 2 shown/);
});

test("captions show the last part of a slash-separated name", () => {
  const p = loadPanel();
  assert.equal(p.leafName("Icon / Arrow Right"), "Arrow Right");
  assert.equal(p.leafName("Button"), "Button");
  assert.equal(p.leafName("Odd /"), "Odd /");
  const [card] = p.groupBySet([{ id: "1", name: "Icon / Align Left", set: null, variant: null, page: "Icon", thumb: "a.png" }]);
  assert.equal(p.cardText(card).caption, "Align Left");
  assert.match(p.cardText(card).tip, /^Icon \/ Align Left/);
});
