import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPanel } from "../support/panel.mjs";

const SETTINGS = "/Scripts/Division_assets/settings.json";
const CACHE = "/fake-home/tester/cache";

const v = (id, Size) => ({
  id, name: "Button", set: "Button", variant: { Size }, page: "Buttons", thumb: `assets/b${id}.png`, svg: `assets/b${id}.svg`,
});
const SEG = { id: "7", name: "Segmented Control", set: null, variant: null, page: "Inputs", thumb: "assets/s.png", svg: "assets/s.svg" };

function open(components) {
  const m = { format: "division-manifest@1", library: "Fuyu Design System", version: 7, count: components.length, components };
  const p = loadPanel({ files: { [SETTINGS]: '{"cache":"~/cache"}', [CACHE + "/manifest.json"]: JSON.stringify(m) } });
  p.runTimers();
  return p;
}

test("wrapCaption keeps short names on one line", () => {
  const p = loadPanel();
  assert.equal(p.wrapCaption("Button", 18), "Button");
  assert.equal(p.wrapCaption("Segmented Control", 18), "Segmented Control");
});

test("wrapCaption breaks long names at a space instead of cutting them", () => {
  const p = loadPanel();
  assert.equal(p.wrapCaption("Segmented Control Group", 18), "Segmented Control\nGroup");
  assert.equal(p.wrapCaption("Chat Response Actions", 18), "Chat Response\nActions");
});

test("wrapCaption trims only what doesn't fit on two lines", () => {
  const p = loadPanel();
  assert.equal(p.wrapCaption("Superlongcomponentname", 16), "Superlongcompon…");
  assert.equal(p.wrapCaption("Card Supercalifragilisticexpialidocious", 16), "Card\nSupercalifragil…");
});

test("a card shows the full name of a component like Segmented Control", () => {
  const p = open([SEG]);
  assert.equal(p.cardText(p.cards[0]).caption, "Segmented Control");
  assert.ok(p.widgets.some((w) => w.kind === "Label" && w.text === "Segmented Control"));
});

test("the header holds the library name and Refresh; search sits on its own row", () => {
  const p = open([SEG]);
  assert.deepEqual(p.header.items.map((w) => w.kind), ["Label", "Button"]);
  assert.equal(p.header.items[0].text, "Fuyu Design System  ·  v7");
  assert.equal(p.header.items[1].arg, "Refresh");
  assert.equal(p.search.placeholder, "Search");
});

const SET = [v("1", "Small"), v("2", "Large")];
const cardsOf = (p) => p.widgets.filter((w) => w.kind === "ImageButton");

test("no card is open when the panel opens; every card's dropdowns are hidden", () => {
  const p = open([...SET, SEG]);
  assert.equal(p.openEntry, null);
  assert.equal(p.grid.kind, "VLayout", "one column of cards");
  assert.ok(p.grid.items.length === 2);
});

test("clicking a set's card opens its dropdowns and an Add to comp button; the button places the picked variant", () => {
  const p = open([...SET, SEG]);
  const placed = [];
  p.place = (c) => placed.push(c.id);
  const [btn] = cardsOf(p);
  btn.onClick();
  assert.equal(placed.length, 0, "opening a card never places");
  assert.equal(p.openEntry.drawer.hidden, false);
  assert.deepEqual(Object.keys(p.pickDrops), ["Size"]);
  assert.equal(p.openEntry.addBtn.arg, "Add to comp");
  p.pickDrops.Size.setText("Large");
  p.pickDrops.Size.onValueChanged();
  assert.match(btn.image, /b2/, "the card's picture follows the chosen variant");
  p.openEntry.addBtn.onClick();
  assert.deepEqual(placed, ["2"]);
});

test("clicking the open card again closes it without placing", () => {
  const p = open([...SET, SEG]);
  const placed = [];
  p.place = (c) => placed.push(c.id);
  const [btn] = cardsOf(p);
  btn.onClick();
  const entry = p.openEntry;
  btn.onClick();
  assert.equal(p.openEntry, null);
  assert.equal(entry.drawer.hidden, true);
  assert.equal(entry.props.items.length, 0);
  assert.deepEqual(placed, []);
});

test("only one card is open at a time", () => {
  const ICONS = [
    { id: "5", name: "Icon / Arrow", set: null, variant: null, page: "Icons", thumb: "assets/i5.png", svg: "assets/i5.svg" },
    { id: "6", name: "Icon / Camera", set: null, variant: null, page: "Icons", thumb: "assets/i6.png", svg: "assets/i6.svg" },
  ];
  const p = open([...SET, ...ICONS]);
  const [btn, icon] = cardsOf(p);
  btn.onClick();
  const first = p.openEntry;
  icon.onClick();
  assert.notEqual(p.openEntry, first);
  assert.equal(first.drawer.hidden, true, "the first card closed");
  assert.equal(first.props.items.length, 0, "and its dropdowns were removed");
  assert.deepEqual(Object.keys(p.pickDrops), ["Icon"]);
});

test("a single component's card opens to just an Add to comp button", () => {
  const p = open([...SET, SEG]);
  const placed = [];
  p.place = (c) => placed.push(c.id);
  cardsOf(p)[1].onClick();
  assert.deepEqual(placed, [], "opening doesn't place");
  assert.deepEqual(Object.keys(p.pickDrops), []);
  assert.equal(p.openEntry.props.items.length, 1);
  p.openEntry.addBtn.onClick();
  assert.deepEqual(placed, ["7"]);
});

test("a new search closes the open card", () => {
  const p = open([...SET, SEG]);
  cardsOf(p)[0].onClick();
  p.render();
  assert.equal(p.openEntry, null);
});

test("fitBox keeps a picture's shape inside the card", () => {
  const p = loadPanel();
  assert.deepEqual(plain(p.fitBox(400, 100, 220, 110)), { w: 220, h: 55 });
  assert.deepEqual(plain(p.fitBox(32, 32, 220, 110)), { w: 110, h: 110 });
  assert.deepEqual(plain(p.fitBox(undefined, undefined, 220, 110)), { w: 110, h: 110 });
});

test("the open card gets a ring in the accent colour and a tint; closing removes both", () => {
  const p = open([...SET, SEG]);
  const [btn, seg] = cardsOf(p);
  btn.onClick();
  const box = p.openEntry.box;
  assert.deepEqual([...box.border], ["#accent", 2]);
  assert.equal(box.bg, "#tint");
  seg.onClick(); // opening another card moves the ring
  assert.equal(box.border, null);
  assert.equal(box.bg, "#00000000");
  assert.deepEqual([...p.openEntry.box.border], ["#accent", 2]);
  seg.onClick();
  assert.equal(p.grid.items.every((b) => !b.border), true, "no card is ringed when none is open");
});

const plain = (x) => JSON.parse(JSON.stringify(x));
