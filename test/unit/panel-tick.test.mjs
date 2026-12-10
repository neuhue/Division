import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPanel } from "../support/panel.mjs";

const SETTINGS = "/Scripts/Division_assets/settings.json";
const CACHE = "/fake-home/tester/cache";
const one = (id, name) => ({ id, name, set: null, variant: null, page: "P", thumb: `assets/${id}.png`, svg: `assets/${id}.svg` });
const v = (id, Size) => ({ id, name: "Button", set: "Button", variant: { Size }, page: "P", thumb: `assets/b${id}.png`, svg: `assets/b${id}.svg` });

function open(components, height = 500) {
  const m = { format: "division-manifest@1", library: "Lib", version: 1, count: components.length, components };
  const p = loadPanel({ files: { [SETTINGS]: '{"cache":"~/cache"}', [CACHE + "/manifest.json"]: JSON.stringify(m) } });
  p.ui.windowSize = { width: 280, height };
  p.runTimers();
  return p;
}
const strip = (p) => p.widgets.find((w) => w.kind === "Draw");
// The strip's y axis points up, so convert back to "from the top".
const tickRect = (p) => {
  const d = strip(p);
  if (!d.paths.length) return null;
  const viewH = d.size[1];
  const ys = d.paths[0].p.pts.map((pt) => pt[1]);
  return { y: viewH - Math.max(...ys), h: Math.max(...ys) - Math.min(...ys) };
};
const many = (n) => Array.from({ length: n }, (_, i) => one(String(i + 10), "Card " + (i + 1)));

test("tickSpot places the tick in proportion to the whole list", () => {
  const p = loadPanel();
  assert.deepEqual({ ...p.tickSpot([100, 100, 100, 100], 0, 200) }, { y: 0, h: 50 });
  assert.deepEqual({ ...p.tickSpot([100, 100, 100, 100], 2, 200) }, { y: 100, h: 50 });
  assert.deepEqual({ ...p.tickSpot([100, 100, 100, 100], 3, 400 / 2) }, { y: 150, h: 50 });
});

test("tickSpot marks nothing when no card is open or the list fits", () => {
  const p = loadPanel();
  assert.equal(p.tickSpot([100, 100], -1, 100), null);
  assert.equal(p.tickSpot([100, 100], 0, 200), null, "no scrolling, no tick");
  assert.equal(p.tickSpot([100, 100], 0, 0), null);
});

test("a tick stays visible in a very long list and never runs off the strip", () => {
  const p = loadPanel();
  const heights = Array(1000).fill(100);
  const s = p.tickSpot(heights, 999, 300);
  assert.equal(s.h, 4);
  assert.ok(s.y + s.h <= 300);
});

test("cardHeight grows with a second caption line and with an open card's dropdowns", () => {
  const p = loadPanel();
  const cards = p.groupBySet([v("1", "S"), v("2", "L"), one("9", "Chat Response Actions"), one("8", "Avatar")]);
  const [button, chat, avatar] = cards;
  assert.equal(p.cardHeight(avatar, false), p.CARD_PITCH);
  assert.equal(p.cardHeight(chat, false), p.CARD_PITCH + p.CAPTION_LINE);
  assert.equal(p.cardHeight(button, true), p.CARD_PITCH + p.OPEN_BASE + p.OPEN_ROW);
});

test("opening a card in a scrolling list draws a tick; closing it clears the tick", () => {
  const p = open(many(10), 500); // 10 cards: the list scrolls
  const thumbs = p.widgets.filter((w) => w.kind === "ImageButton");
  assert.equal(tickRect(p), null, "nothing open, no tick");
  thumbs[5].onClick();
  const t = tickRect(p);
  assert.ok(t, "tick drawn");
  assert.equal(strip(p).paths[0].paint.color, "#accent");
  // Card 6 of 10, each 160 tall except the open one: about halfway down.
  const total = 9 * p.CARD_PITCH + p.CARD_PITCH + p.OPEN_BASE;
  assert.equal(t.y, Math.round((5 * p.CARD_PITCH) / total * (500 - p.LIST_CHROME)));
  thumbs[5].onClick();
  assert.equal(tickRect(p), null);
});

test("the tick follows when another card opens", () => {
  const p = open(many(10), 500);
  const thumbs = p.widgets.filter((w) => w.kind === "ImageButton");
  thumbs[1].onClick();
  const a = tickRect(p).y;
  thumbs[8].onClick();
  assert.ok(tickRect(p).y > a);
});

test("no tick when the whole list fits in the panel", () => {
  const p = open(many(2), 800);
  p.widgets.filter((w) => w.kind === "ImageButton")[0].onClick();
  assert.equal(tickRect(p), null);
});

test("resizing the panel redraws the tick in the same proportion", () => {
  const p = open(many(10), 500);
  p.widgets.filter((w) => w.kind === "ImageButton")[5].onClick();
  const small = tickRect(p);
  p.ui.windowSize = { width: 280, height: 900 };
  p.ui.onResize();
  const big = tickRect(p);
  assert.deepEqual(strip(p).size, [p.TICK_W, 900 - p.LIST_CHROME]);
  assert.ok(Math.abs(big.y / (900 - p.LIST_CHROME) - small.y / (500 - p.LIST_CHROME)) < 0.01);
});

test("the strip leaves room for the Show more button, so the status line stays in view (#59)", () => {
  const p = open(many(70), 500); // 70 cards: the first page of 60 shows "Show 10 more"
  assert.equal(p.moreShown, true);
  assert.equal(strip(p).size[1], 500 - p.LIST_CHROME - p.MORE_BUTTON);
  p.moreBtn.onClick();
  p.runTimers();
  assert.equal(p.moreShown, false);
  assert.equal(strip(p).size[1], 500 - p.LIST_CHROME);
});
